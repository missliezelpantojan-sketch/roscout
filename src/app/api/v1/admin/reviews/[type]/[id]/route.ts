import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
const reviewSchema = z.object({ action: z.enum(["resolve", "dismiss", "grant", "reject"]), reason: z.string().trim().min(8).max(1000) });

export async function PATCH(request: Request, context: { params: Promise<{ type: string; id: string }> }) {
  try {
    const actor = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const { type, id } = await context.params;
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose a review action and provide a reason." }, { status: 400 });
    const db = getPrisma();
    if (type === "appeal") {
      const appeal = await db.appeal.findUnique({ where: { id } });
      if (!appeal || !["OPEN", "UNDER_REVIEW"].includes(appeal.status)) return Response.json({ error: "Open appeal not found." }, { status: 404 });
      if (parsed.data.action !== "grant" && parsed.data.action !== "reject") return Response.json({ error: "Appeals can be granted or rejected." }, { status: 400 });
      const status = parsed.data.action === "grant" ? "RESOLVED" : "DISMISSED";
      const result = await db.$transaction(async (tx) => {
        const updated = await tx.appeal.update({ where: { id }, data: { status, resolvedAt: new Date(), resolvedBy: actor.id } });
        const moderationCase = await tx.moderationCase.findUnique({ where: { id: appeal.moderationId } });
        if (parsed.data.action === "grant") {
          await tx.user.update({ where: { id: appeal.userId }, data: { status: "ACTIVE", suspendedUntil: null } });
          await tx.session.deleteMany({ where: { userId: appeal.userId } });
          if (moderationCase) await tx.moderationCase.update({ where: { id: moderationCase.id }, data: { status: "RESOLVED", closedAt: new Date() } });
        } else if (moderationCase) await tx.moderationCase.update({ where: { id: moderationCase.id }, data: { status: "DISMISSED", closedAt: new Date() } });
        await tx.auditLog.create({ data: { actorUserId: actor.id, action: `appeal.${parsed.data.action}`, targetType: "appeal", targetId: id, reason: parsed.data.reason, before: { status: appeal.status }, after: { status }, outcome: "SUCCESS" } });
        await tx.notification.create({ data: { userId: appeal.userId, kind: "appeal.reviewed", title: `Appeal ${status.toLowerCase()}`, body: parsed.data.reason, data: { appealId: id, status } } });
        return updated;
      });
      return Response.json({ data: result });
    }
    if (type === "report") {
      const report = await db.report.findUnique({ where: { id } });
      if (!report || !["OPEN", "UNDER_REVIEW"].includes(report.status)) return Response.json({ error: "Open report not found." }, { status: 404 });
      if (parsed.data.action !== "resolve" && parsed.data.action !== "dismiss") return Response.json({ error: "Reports can be resolved or dismissed." }, { status: 400 });
      const status = parsed.data.action === "resolve" ? "RESOLVED" : "DISMISSED";
      const updated = await db.report.update({ where: { id }, data: { status } });
      await db.auditLog.create({ data: { actorUserId: actor.id, action: `report.${parsed.data.action}`, targetType: report.targetType, targetId: report.targetId, reason: parsed.data.reason, before: { status: report.status, reportId: report.id }, after: { status }, outcome: "SUCCESS" } });
      if (report.reporterUserId) await db.notification.create({ data: { userId: report.reporterUserId, kind: "report.reviewed", title: "Report reviewed", body: "Your report has been reviewed.", data: { reportId: id, status } } });
      return Response.json({ data: updated });
    }
    return Response.json({ error: "Unknown review type." }, { status: 404 });
  } catch (error) { return accessErrorResponse(error); }
}
