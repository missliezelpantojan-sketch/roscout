import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"]);
    const db = getPrisma();
    const [verifications, listings, reports, appeals, moderation] = await Promise.all([
      db.sellerVerification.findMany({ where: { status: { in: ["PENDING", "ADDITIONAL_EVIDENCE_REQUIRED", "UNDER_REVIEW"] } }, orderBy: { submittedAt: "asc" }, take: 100, include: { sellerProfile: { include: { user: { select: { id: true, email: true, username: true, name: true } } } }, evidence: { orderBy: { createdAt: "desc" } } } }),
      db.sellerListing.findMany({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } }, orderBy: { submittedAt: "asc" }, take: 100, include: { game: { select: { id: true, title: true, universeId: true, creatorName: true, gameUrl: true } }, sellerProfile: { include: { user: { select: { id: true, email: true, username: true, name: true } } } } } }),
      db.report.findMany({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } }, orderBy: { createdAt: "asc" }, take: 100 }),
      db.appeal.findMany({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } }, orderBy: { submittedAt: "asc" }, take: 100, include: { user: { select: { id: true, email: true, username: true, status: true } } } }),
      db.moderationCase.findMany({ orderBy: { openedAt: "desc" }, take: 50, include: { target: { select: { id: true, email: true, username: true, status: true } }, actions: { orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true, email: true } } } } } })
    ]);
    return jsonWithBigInt({ verifications, listings, reports, appeals, moderation });
  } catch (error) { return accessErrorResponse(error); }
}
