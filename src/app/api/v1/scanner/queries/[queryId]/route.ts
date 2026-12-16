import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { ROTRENDS_DISCOVERY_SOURCE, WEB_DISCOVERY_SOURCE } from "@/lib/discovery-config";

export const runtime = "nodejs";

const updateSchema = z.object({ active: z.boolean(), reason: z.string().trim().min(5).max(500) });
export async function PATCH(request: Request, context: { params: Promise<{ queryId: string }> }) {
  try {
    const identity = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const { queryId } = await context.params;
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide an active state and reason." }, { status: 400 });
    const db = getPrisma();
    const before = await db.discoveryQuery.findFirst({ where: { id: queryId, source: { in: [WEB_DISCOVERY_SOURCE, ROTRENDS_DISCOVERY_SOURCE] } } });
    if (!before) return Response.json({ error: "Discovery query not found." }, { status: 404 });
    const result = await db.$transaction(async (tx) => {
      const after = await tx.discoveryQuery.update({ where: { id: queryId }, data: { active: parsed.data.active } });
      await tx.auditLog.create({ data: { actorUserId: identity.id, action: "scanner.query.updated", targetType: "discovery_query", targetId: queryId, reason: parsed.data.reason, before: { active: before.active }, after: { active: after.active }, outcome: "SUCCESS" } });
      return after;
    });
    return Response.json({ data: result });
  } catch (error) { return accessErrorResponse(error); }
}
