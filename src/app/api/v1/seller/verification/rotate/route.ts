import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
const rotateSchema = z.object({ verificationId: z.string().min(8).max(32) });
export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = rotateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose an open seller verification." }, { status: 400 });
    const db = getPrisma();
    const verification = await db.sellerVerification.findFirst({ where: { id: parsed.data.verificationId, sellerProfile: { userId: identity.id } }, include: { sellerProfile: true } });
    if (!verification || verification.status !== "PENDING" || !verification.claimUniverseId || !verification.claimedCreatorId) return Response.json({ error: "No active public control challenge can be renewed." }, { status: 409 });
    if (verification.challengeRotations >= 3) return Response.json({ error: "Challenge renewal limit reached. Contact support for human review." }, { status: 429 });
    if (verification.challengeIssuedAt && Date.now() - verification.challengeIssuedAt.getTime() < 60_000) return Response.json({ error: "Wait one minute before renewing this challenge." }, { status: 429 });
    const token = `rosc-verify:${randomBytes(24).toString("base64url")}`;
    const updated = await db.sellerVerification.update({ where: { id: verification.id }, data: { challengeTokenHash: createHash("sha256").update(token).digest("hex"), challengeExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), challengeIssuedAt: new Date(), challengeAttempts: 0, challengeRotations: { increment: 1 } } });
    await db.activityEvent.create({ data: { userId: identity.id, eventType: "seller.challenge.renewed", summary: "Renewed a seller control challenge.", objectType: "seller_verification", objectId: updated.id } });
    return Response.json({ verificationId: updated.id, challenge: token, instructions: `Add the exact text ${token} to the public experience description, then return to RoScout to check it. This is a current public control signal, not proof of legal ownership or transfer authority.` });
  } catch (error) { return accessErrorResponse(error); }
}
