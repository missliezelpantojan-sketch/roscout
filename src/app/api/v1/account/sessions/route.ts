import { getPrisma } from "@/lib/prisma";
import { getAuth } from "@/lib/auth";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const sessions = await getPrisma().session.findMany({ where: { userId: identity.id, expiresAt: { gt: new Date() } }, orderBy: { updatedAt: "desc" }, select: { id: true, createdAt: true, updatedAt: true, expiresAt: true, ipAddress: true, userAgent: true } });
    return Response.json({ data: sessions.map((session) => ({ ...session, current: session.id === identity.sessionId })) });
  } catch (error) { return accessErrorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    await getAuth().api.revokeSessions({ headers: request.headers });
    await getPrisma().auditLog.create({ data: { actorUserId: identity.id, action: "session.revoke_all", targetType: "user", targetId: identity.id, reason: "User revoked all sessions from account settings.", outcome: "SUCCESS" } });
    return Response.json({ success: true, message: "All sessions were revoked. Sign in again on this device." });
  } catch (error) { return accessErrorResponse(error); }
}
