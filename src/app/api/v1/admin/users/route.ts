import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"]);
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim().slice(0, 120);
    const page = Math.max(1, Math.min(1000, Number(url.searchParams.get("page") ?? 1) || 1));
    const db = getPrisma();
    const where = q ? { OR: [{ email: { contains: q, mode: "insensitive" as const } }, { username: { contains: q, mode: "insensitive" as const } }, { name: { contains: q, mode: "insensitive" as const } }] } : {};
    const [users, total] = await Promise.all([
      db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 30, take: 30, select: { id: true, name: true, email: true, username: true, emailVerified: true, twoFactorEnabled: true, status: true, suspendedUntil: true, createdAt: true, roles: { where: { revokedAt: null }, select: { role: true } }, loginEvents: { orderBy: { createdAt: "desc" }, take: 1, select: { success: true, createdAt: true, riskFlags: true } }, ownerRecord: { select: { singletonKey: true } } } }),
      db.user.count({ where })
    ]);
    return Response.json({ data: users.map((user) => ({ ...user, roles: [...new Set([...user.roles.map((item) => item.role), ...(user.ownerRecord ? ["OWNER"] : [])])] })), page, total, pageSize: 30 });
  } catch (error) { return accessErrorResponse(error); }
}

const moderationSchema = z.object({ targetUserId: z.string().min(8).max(32), action: z.enum(["KICK", "TEMPORARY_SUSPENSION", "BAN", "UNBAN"]), reason: z.string().trim().min(8).max(1000), durationSeconds: z.number().int().min(60).max(60 * 60 * 24 * 90).optional() });
export async function POST(request: Request) {
  try {
    const actor = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const parsed = moderationSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide an action, target user, reason, and valid suspension duration." }, { status: 400 });
    if (parsed.data.action === "BAN" && !actor.roles.includes("OWNER")) return Response.json({ error: "Permanent bans require owner permissions." }, { status: 403 });
    if (parsed.data.action === "TEMPORARY_SUSPENSION" && !parsed.data.durationSeconds) return Response.json({ error: "Choose a suspension duration." }, { status: 400 });
    if (parsed.data.targetUserId === actor.id) return Response.json({ error: "You cannot moderate your own account." }, { status: 400 });
    const db = getPrisma();
    const target = await db.user.findUnique({ where: { id: parsed.data.targetUserId }, select: { id: true, status: true, roles: { where: { revokedAt: null }, select: { role: true } }, ownerRecord: { select: { singletonKey: true } } } });
    if (!target) return Response.json({ error: "Target user not found." }, { status: 404 });
    if (target.ownerRecord || target.roles.some((item) => item.role === "OWNER")) return Response.json({ error: "The platform owner is protected from moderation actions." }, { status: 403 });
    if (!actor.roles.includes("OWNER") && target.roles.some((item) => item.role === "ADMIN" || item.role === "MODERATOR")) return Response.json({ error: "Only the owner can moderate another privileged account." }, { status: 403 });

    const durationSeconds = parsed.data.action === "TEMPORARY_SUSPENSION" ? parsed.data.durationSeconds! : null;
    const suspendedUntil = durationSeconds ? new Date(Date.now() + durationSeconds * 1000) : null;
    const result = await db.$transaction(async (tx) => {
      const moderationCase = await tx.moderationCase.create({ data: { targetUserId: target.id, subjectType: "user", subjectId: target.id, reason: parsed.data.reason, status: "OPEN" } });
      const nextStatus = parsed.data.action === "BAN" ? "BANNED" : parsed.data.action === "TEMPORARY_SUSPENSION" ? "SUSPENDED" : parsed.data.action === "UNBAN" ? "ACTIVE" : target.status;
      if (parsed.data.action !== "KICK") await tx.user.update({ where: { id: target.id }, data: { status: nextStatus, suspendedUntil: parsed.data.action === "TEMPORARY_SUSPENSION" ? suspendedUntil : null } });
      if (parsed.data.action === "KICK" || parsed.data.action === "TEMPORARY_SUSPENSION" || parsed.data.action === "BAN") await tx.session.deleteMany({ where: { userId: target.id } });
      const action = await tx.moderationAction.create({ data: { caseId: moderationCase.id, actorUserId: actor.id, targetUserId: target.id, action: parsed.data.action, reason: parsed.data.reason, durationSeconds } });
      await tx.auditLog.create({ data: { actorUserId: actor.id, action: `moderation.${parsed.data.action.toLowerCase()}`, targetType: "user", targetId: target.id, reason: parsed.data.reason, before: { status: target.status }, after: { status: nextStatus, suspendedUntil }, outcome: "SUCCESS" } });
      return { moderationCase, action, status: nextStatus, suspendedUntil };
    });
    return Response.json(result, { status: 201 });
  } catch (error) { return accessErrorResponse(error); }
}
