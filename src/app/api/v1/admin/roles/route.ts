import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
const schema = z.object({ targetUserId: z.string().min(8).max(32), role: z.enum(["ADMIN", "MODERATOR"]), action: z.enum(["grant", "revoke"]), reason: z.string().trim().min(8).max(1000) });

export async function POST(request: Request) {
  try {
    const actor = await requirePrivilegedIdentity(request.headers, ["OWNER"], true);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose an admin role action and provide a reason." }, { status: 400 });
    if (parsed.data.targetUserId === actor.id) return Response.json({ error: "The owner cannot modify their own roles." }, { status: 400 });
    const db = getPrisma();
    const target = await db.user.findUnique({ where: { id: parsed.data.targetUserId }, select: { id: true, ownerRecord: { select: { singletonKey: true } } } });
    if (!target) return Response.json({ error: "Target user not found." }, { status: 404 });
    if (target.ownerRecord) return Response.json({ error: "The single owner role is managed only by the owner bootstrap process." }, { status: 403 });
    const result = await db.$transaction(async (tx) => {
      const current = await tx.roleAssignment.findUnique({ where: { userId_role: { userId: target.id, role: parsed.data.role } } });
      const active = current?.revokedAt === null;
      if (parsed.data.action === "grant" && !active) {
        if (current) await tx.roleAssignment.update({ where: { id: current.id }, data: { revokedAt: null, grantedBy: actor.id, grantedAt: new Date(), reason: parsed.data.reason } });
        else await tx.roleAssignment.create({ data: { userId: target.id, role: parsed.data.role, grantedBy: actor.id, reason: parsed.data.reason } });
      }
      if (parsed.data.action === "revoke" && active) await tx.roleAssignment.updateMany({ where: { userId: target.id, role: parsed.data.role, revokedAt: null }, data: { revokedAt: new Date(), reason: parsed.data.reason } });
      await tx.auditLog.create({ data: { actorUserId: actor.id, action: `role.${parsed.data.action}`, targetType: "user", targetId: target.id, reason: parsed.data.reason, before: { role: parsed.data.role, assigned: Boolean(active) }, after: { role: parsed.data.role, assigned: parsed.data.action === "grant" }, outcome: "SUCCESS" } });
      return { role: parsed.data.role, assigned: parsed.data.action === "grant", changed: parsed.data.action === "grant" ? !active : Boolean(active) };
    });
    return Response.json(result);
  } catch (error) { return accessErrorResponse(error); }
}
