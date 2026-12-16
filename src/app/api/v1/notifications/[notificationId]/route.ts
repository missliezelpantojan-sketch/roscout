import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ notificationId: string }> }) {
  try {
    const identity = await requireIdentity(request.headers);
    const { notificationId } = await context.params;
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || !("read" in body) || typeof body.read !== "boolean") return Response.json({ error: "Provide a read state." }, { status: 400 });
    const result = await getPrisma().notification.updateMany({ where: { id: notificationId, userId: identity.id }, data: { readAt: body.read ? new Date() : null } });
    if (result.count === 0) return Response.json({ error: "Notification not found." }, { status: 404 });
    return Response.json({ success: true });
  } catch (error) { return accessErrorResponse(error); }
}
