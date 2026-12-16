import { createHash } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";
import { fetchGameDetails } from "@/lib/roblox-public";
import { jsonWithBigInt } from "@/lib/json";

export const runtime = "nodejs";

const checkSchema = z.object({ verificationId: z.string().min(8).max(32), challenge: z.string().min(20).max(100) });
export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = checkSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide the active verification and its challenge." }, { status: 400 });
    const db = getPrisma();
    const verification = await db.sellerVerification.findFirst({ where: { id: parsed.data.verificationId, sellerProfile: { userId: identity.id } }, include: { sellerProfile: true } });
    if (!verification) return Response.json({ error: "Seller verification not found." }, { status: 404 });
    if (verification.status !== "PENDING" || !verification.challengeTokenHash || !verification.claimUniverseId) return Response.json({ error: "This verification is not waiting for a public challenge." }, { status: 409 });
    if (!verification.challengeExpiresAt || verification.challengeExpiresAt <= new Date()) return Response.json({ error: "The challenge expired. Start a new seller verification request." }, { status: 410 });
    const increment = await db.sellerVerification.updateMany({ where: { id: verification.id, challengeAttempts: { lt: 5 }, status: "PENDING" }, data: { challengeAttempts: { increment: 1 } } });
    if (!increment.count) return Response.json({ error: "Challenge attempt limit reached. Start a new verification request." }, { status: 429 });
    const challengeMatches = createHash("sha256").update(parsed.data.challenge).digest("hex") === verification.challengeTokenHash;
    if (!challengeMatches) return Response.json({ error: "Challenge does not match this verification request." }, { status: 400 });
    const universeId = Number(verification.claimUniverseId);
    const game = (await fetchGameDetails([universeId]))[0];
    const creatorMatches = Boolean(game && game.creator?.type?.toLowerCase() === "user" && BigInt(game.creator.id ?? 0) === verification.sellerProfile.robloxUserId);
    const descriptionMatches = Boolean(game?.description?.includes(parsed.data.challenge));
    const verified = creatorMatches && descriptionMatches;
    const evidenceSummary = {
      ...(typeof verification.evidenceSummary === "object" && verification.evidenceSummary !== null && !Array.isArray(verification.evidenceSummary) ? verification.evidenceSummary : {}),
      publicCreatorMatch: creatorMatches,
      publicChallengeMatched: descriptionMatches,
      checkedAt: new Date().toISOString(),
      gameTitle: game?.name ?? null
    } as Prisma.InputJsonValue;
    const updated = await db.$transaction(async (tx) => {
      const next = await tx.sellerVerification.update({
        where: { id: verification.id },
        data: {
          status: verified ? "UNDER_REVIEW" : "ADDITIONAL_EVIDENCE_REQUIRED",
          botOutcome: verified ? "PUBLIC_CREATOR_AND_CHALLENGE_MATCHED" : !creatorMatches ? "CREATOR_MISMATCH" : "CHALLENGE_NOT_VISIBLE",
          botConfidence: verified ? 1 : 0.1,
          reason: verified ? "Public creator ID and one-time description challenge both matched. Human seller-eligibility review is still required." : !creatorMatches ? "The experience creator ID did not match the authenticated claimant's Roblox username." : "The challenge was not found in the current public experience description.",
          challengeTokenHash: null,
          challengeExpiresAt: null,
          evidenceSummary,
          reviewedAt: null,
          evidence: { create: [{ evidenceType: "public_description_challenge", sourceUrl: `https://games.roblox.com/v1/games?universeIds=${universeId}`, description: verified ? "Public creator ID and description challenge matched." : "Public creator/challenge signals did not both match.", contentHash: game?.description ? createHash("sha256").update(game.description).digest("hex") : null, reviewedByBot: true, botResult: { creatorMatches, descriptionMatches, checkedAt: new Date().toISOString() } as Prisma.InputJsonValue }] }
        }
      });
      await tx.sellerProfile.update({ where: { id: verification.sellerProfileId }, data: { status: verified ? "UNDER_REVIEW" : "ADDITIONAL_EVIDENCE_REQUIRED", reviewReason: next.reason } });
      await tx.game.updateMany({ where: { universeId: BigInt(universeId) }, data: { eligibility: "NEEDS_REVIEW", exclusionReason: verified ? "Seller claim is awaiting human eligibility review." : "Seller control check did not pass." } });
      await tx.activityEvent.create({ data: { userId: identity.id, eventType: "seller.verification.checked", summary: verified ? "Seller control evidence matched and was sent to human review." : "Seller control evidence needs additional review.", objectType: "seller_verification", objectId: verification.id } });
      return next;
    });
    return jsonWithBigInt({ verification: updated, message: updated.reason });
  } catch (error) { return accessErrorResponse(error); }
}
