import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { ROTRENDS_DISCOVERY_SOURCE, WEB_DISCOVERY_SOURCE } from "@/lib/discovery-config";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"]);
    const queries = await getPrisma().discoveryQuery.findMany({ where: { source: { in: [WEB_DISCOVERY_SOURCE, ROTRENDS_DISCOVERY_SOURCE] } }, orderBy: [{ active: "desc" }, { source: "asc" }, { category: "asc" }, { phrase: "asc" }] });
    return Response.json({ data: queries });
  } catch (error) { return accessErrorResponse(error); }
}

const createQuerySchema = z.object({ phrase: z.string().trim().min(2).max(100), category: z.string().trim().min(2).max(60), reason: z.string().trim().min(5).max(500) });
export async function POST(request: Request) {
  try {
    const identity = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const parsed = createQuerySchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide a phrase, category, and reason." }, { status: 400 });
    const db = getPrisma();
    const query = await db.$transaction(async (tx) => {
      const result = await tx.discoveryQuery.upsert({
        where: { phrase_category_source: { phrase: parsed.data.phrase, category: parsed.data.category, source: WEB_DISCOVERY_SOURCE } },
        create: { phrase: parsed.data.phrase, category: parsed.data.category, source: WEB_DISCOVERY_SOURCE, createdBy: identity.id },
        update: { active: true }
      });
      await tx.auditLog.create({ data: { actorUserId: identity.id, action: "scanner.query.created_or_enabled", targetType: "discovery_query", targetId: result.id, reason: parsed.data.reason, after: { phrase: result.phrase, category: result.category, active: result.active }, outcome: "SUCCESS" } });
      return result;
    });
    return Response.json({ data: query }, { status: 201 });
  } catch (error) { return accessErrorResponse(error); }
}
