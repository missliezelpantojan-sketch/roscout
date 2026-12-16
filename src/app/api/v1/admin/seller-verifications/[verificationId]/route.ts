import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

const reviewSchema = z.object({ action: z.enum(["approve", "reject", "request_evidence"]), reason: z.string().trim().min(8).max(1000) });
export async function PATCH(request: Request, context: { params: Promise<{ verificationId: string }> }) {
  try {
    const actor = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const { verificationId } = await context.params;
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose a review action and provide a reason." }, { status: 400 });
    const db = getPrisma();
    const verification = await db.sellerVerification.findUnique({ where: { id: verificationId }, include: { sellerProfile: true } });
    if (!verification) return Response.json({ error: "Seller verification not found." }, { status: 404 });
    if (verification.status === "VERIFIED" || verification.status === "REJECTED" || verification.status === "EXPIRED") return Response.json({ error: "This verification is already final." }, { status: 409 });
    if (parsed.data.action === "approve") {
      const summary = verification.evidenceSummary;
      const challengeMatched = typeof summary === "object" && summary !== null && !Array.isArray(summary) && "publicChallengeMatched" in summary && summary.publicChallengeMatched === true && "publicCreatorMatch" in summary && summary.publicCreatorMatch === true;
      if (!challengeMatched) return Response.json({ error: "Approval requires a public creator match and matching experience-description challenge." }, { status: 409 });
    }
    const result = await db.$transaction(async (tx) => {
      const status = parsed.data.action === "approve" ? "VERIFIED" : parsed.data.action === "reject" ? "REJECTED" : "ADDITIONAL_EVIDENCE_REQUIRED";
      const updated = await tx.sellerVerification.update({ where: { id: verification.id }, data: { status, reviewerId: actor.id, reviewedAt: new Date(), reason: parsed.data.reason } });
      const expiresAt = parsed.data.action === "approve" ? new Date(Date.now() + 180 * 24 * 60 * 60 * 1000) : null;
      await tx.sellerProfile.update({ where: { id: verification.sellerProfileId }, data: { status, verifiedAt: parsed.data.action === "approve" ? new Date() : null, expiresAt, reviewReason: parsed.data.reason } });
      const userId = verification.sellerProfile.userId;
      await tx.notification.create({ data: { userId, kind: "seller.verification.reviewed", title: `Seller verification ${status.toLowerCase().replaceAll("_", " ")}`, body: parsed.data.reason, data: { verificationId: verification.id, status } } });
      await tx.auditLog.create({ data: { actorUserId: actor.id, action: `seller.verification.${parsed.data.action}`, targetType: "seller_verification", targetId: verification.id, reason: parsed.data.reason, before: { status: verification.status }, after: { status }, outcome: "SUCCESS" } });
      return updated;
    });
    return Response.json({ data: result });
  } catch (error) { return accessErrorResponse(error); }
}
