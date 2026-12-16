import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const db = getPrisma();
    const [user, loginEvents, watchlistCount, unreadNotifications] = await Promise.all([
      db.user.findUnique({ where: { id: identity.id }, select: { id: true, name: true, email: true, username: true, image: true, emailVerified: true, twoFactorEnabled: true, status: true, createdAt: true, updatedAt: true, roles: { where: { revokedAt: null }, select: { role: true } }, ownerRecord: { select: { singletonKey: true } } } }),
      db.loginEvent.findMany({ where: { userId: identity.id }, orderBy: { createdAt: "desc" }, take: 20, select: { success: true, ipHash: true, userAgent: true, riskFlags: true, createdAt: true } }),
      db.watchlistEntry.count({ where: { userId: identity.id } }),
      db.notification.count({ where: { userId: identity.id, readAt: null } })
    ]);
    return Response.json({ user: { ...user, roles: identity.roles }, loginEvents, watchlistCount, unreadNotifications });
  } catch (error) { return accessErrorResponse(error); }
}

const profileSchema = z.object({ name: z.string().trim().min(1).max(80) });
export async function PATCH(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = profileSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Display name must be between 1 and 80 characters." }, { status: 400 });
    const db = getPrisma();
    const before = await db.user.findUnique({ where: { id: identity.id }, select: { name: true } });
    const user = await db.user.update({ where: { id: identity.id }, data: { name: parsed.data.name }, select: { id: true, name: true, email: true, username: true } });
    await db.activityEvent.create({ data: { userId: identity.id, eventType: "profile.updated", summary: "Updated your profile." } });
    if (before?.name !== user.name) {
      await db.auditLog.create({ data: { actorUserId: identity.id, action: "profile.name.updated", targetType: "user", targetId: identity.id, before: { name: before?.name }, after: { name: user.name }, outcome: "SUCCESS" } });
    }
    return Response.json({ user });
  } catch (error) { return accessErrorResponse(error); }
}
