import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";
import { fetchGameDetails, fetchGameThumbnails, resolveRobloxUsername } from "@/lib/roblox-public";
import { ingestRobloxGame } from "@/lib/game-ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const db = getPrisma();
    const profile = await db.sellerProfile.findUnique({ where: { userId: identity.id }, include: { verifications: { orderBy: { submittedAt: "desc" }, take: 20, include: { evidence: { orderBy: { createdAt: "desc" } } } }, listings: { orderBy: { createdAt: "desc" }, include: { game: { select: { id: true, title: true, thumbnailUrl: true, gameUrl: true } } } } } });
    const latestClaim = profile?.verifications[0]?.claimUniverseId;
    const claimGame = latestClaim ? await db.game.findUnique({ where: { universeId: latestClaim }, select: { id: true, title: true, thumbnailUrl: true, gameUrl: true, eligibility: true } }) : null;
    return jsonWithBigInt({ profile, claimGame, accountVerified: identity.emailVerified, username: identity.username });
  } catch (error) { return accessErrorResponse(error); }
}

const verificationSchema = z.object({
  robloxUsername: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_]+$/),
  universeId: z.string().regex(/^\d{1,20}$/),
  consentUserLookup: z.literal(true),
  consentGameMetadata: z.literal(true)
});

export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    if (!identity.emailVerified) return Response.json({ error: "Verify your RoScout email before seller verification." }, { status: 403 });
    const parsed = verificationSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide a Roblox username, universe ID, and both consent confirmations." }, { status: 400 });
    const universeId = Number(parsed.data.universeId);
    if (!Number.isSafeInteger(universeId) || universeId <= 0) return Response.json({ error: "Universe ID must be a positive safe integer." }, { status: 400 });
    const existingProfile = await getPrisma().sellerProfile.findUnique({ where: { userId: identity.id }, select: { status: true, expiresAt: true, verifications: { where: { status: { in: ["PENDING", "ADDITIONAL_EVIDENCE_REQUIRED", "UNDER_REVIEW"] } }, select: { id: true, claimUniverseId: true }, take: 1 } } });
    if (existingProfile?.status === "VERIFIED" && existingProfile.expiresAt && existingProfile.expiresAt > new Date()) return Response.json({ error: "Seller verification is already active." }, { status: 409 });
    if (existingProfile?.verifications.length) return Response.json({ error: "A seller verification is already open. Finish that review or add evidence first." }, { status: 409 });
    const [robloxUser, metadata] = await Promise.all([
      resolveRobloxUsername(parsed.data.robloxUsername),
      fetchGameDetails([universeId])
    ]);
    const game = metadata[0];
    if (!game) return Response.json({ error: "The Roblox public-data source did not return this experience." }, { status: 404 });
    const thumbnailMap = await fetchGameThumbnails([universeId]);
    const storedGame = await ingestRobloxGame({ game, thumbnailUrl: thumbnailMap.get(universeId), discoverySource: "roblox-seller-claim", queryPhrase: "seller-claim", category: "Seller claim" });
    await getPrisma().game.update({ where: { id: storedGame.game.id }, data: { eligibility: "NEEDS_REVIEW", exclusionReason: "Seller claim is awaiting control verification and human review." } });

    const token = `rosc-verify:${randomBytes(24).toString("base64url")}`;
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const ownerMatch = game.creator?.type?.toLowerCase() === "user" && game.creator.id === robloxUser.id;
    const initialStatus = ownerMatch ? "PENDING" : "ADDITIONAL_EVIDENCE_REQUIRED";
    const sourceUrl = `https://games.roblox.com/v1/games?universeIds=${universeId}`;
    const db = getPrisma();
    const profile = await db.$transaction(async (tx) => {
      const sellerProfile = await tx.sellerProfile.upsert({
        where: { userId: identity.id },
        create: { userId: identity.id, status: initialStatus, robloxUserId: BigInt(robloxUser.id), robloxUsername: robloxUser.name },
        update: { status: initialStatus, robloxUserId: BigInt(robloxUser.id), robloxUsername: robloxUser.name, verifiedAt: null, expiresAt: null }
      });
      const duplicate = await tx.sellerVerification.findFirst({ where: { sellerProfileId: sellerProfile.id, claimUniverseId: BigInt(universeId), status: { in: ["PENDING", "ADDITIONAL_EVIDENCE_REQUIRED", "UNDER_REVIEW"] } } });
      if (duplicate) throw new Error("A verification request for this experience is already open.");
      await tx.sellerVerification.updateMany({ where: { sellerProfileId: sellerProfile.id, status: { in: ["PENDING", "ADDITIONAL_EVIDENCE_REQUIRED"] } }, data: { status: "REJECTED", reason: "Replaced by a newer seller verification request." } });
      const verification = await tx.sellerVerification.create({
        data: {
          sellerProfileId: sellerProfile.id,
          claimUniverseId: BigInt(universeId),
          claimPlaceId: game.rootPlaceId == null ? null : BigInt(game.rootPlaceId),
          claimedCreatorId: game.creator?.id == null ? null : BigInt(game.creator.id),
          challengeTokenHash: tokenHash,
          challengeExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          challengeIssuedAt: new Date(),
          status: initialStatus,
          botOutcome: ownerMatch ? "AWAITING_PUBLIC_DESCRIPTION_CHALLENGE" : "CREATOR_RELATIONSHIP_UNCLEAR",
          botConfidence: ownerMatch ? 0.8 : 0.25,
          reason: ownerMatch ? "Roblox public creator ID matched the claimed username. Add the one-time challenge to the experience description; a reviewer will check seller eligibility." : "Public metadata did not prove that the claimed Roblox user is the experience creator. Additional evidence is required.",
          evidenceSummary: { usernameLookupConsent: true, gameMetadataConsent: true, publicCreatorMatch: ownerMatch, gameTitle: game.name, creatorType: game.creator?.type ?? null, creatorId: game.creator?.id ?? null } as Prisma.InputJsonValue,
          evidence: { create: [
            { evidenceType: "roblox_username_lookup", sourceUrl: "https://users.roblox.com/v1/usernames/users", description: `The claimant consented to an experimental public username lookup; resolved to Roblox user ID ${robloxUser.id}.`, reviewedByBot: true, botResult: { username: robloxUser.name, userId: robloxUser.id, consent: true } as Prisma.InputJsonValue },
            { evidenceType: "roblox_experience_metadata", sourceUrl, description: `Fetched public metadata for ${game.name}; creator ID ${game.creator?.id ?? "unavailable"}, type ${game.creator?.type ?? "unavailable"}.`, reviewedByBot: true, botResult: { creatorMatch: ownerMatch, universeId, placeId: game.rootPlaceId ?? null } as Prisma.InputJsonValue }
          ] }
        }
      });
      await tx.activityEvent.create({ data: { userId: identity.id, eventType: "seller.verification.submitted", summary: `Submitted seller control verification for ${game.name}.`, objectType: "seller_verification", objectId: verification.id } });
      return { sellerProfile, verification };
    });
    return jsonWithBigInt({ profile: profile.sellerProfile, verification: profile.verification, challenge: ownerMatch ? token : null, instructions: ownerMatch ? `Add the exact text ${token} to the public description of “${game.name}” within 24 hours, then return to RoScout and check the challenge. This checks current public control signals only and does not prove legal ownership or transfer authority.` : "The public creator relationship did not match your Roblox username. Submit additional evidence for human review; a Roblox username alone is not proof of authority." }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("already open")) return Response.json({ error: error.message }, { status: 409 });
    return accessErrorResponse(error);
  }
}
