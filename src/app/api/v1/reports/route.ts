import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
const reportSchema = z.object({ targetType: z.enum(["game", "listing"]), targetId: z.string().min(8).max(32), reason: z.string().trim().min(5).max(200), details: z.string().trim().max(2000).optional() });
export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = reportSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose a report reason and provide details." }, { status: 400 });
    const db = getPrisma();
    if (parsed.data.targetType === "game" && !await db.game.findUnique({ where: { id: parsed.data.targetId }, select: { id: true } })) return Response.json({ error: "Game not found." }, { status: 404 });
    if (parsed.data.targetType === "listing" && !await db.sellerListing.findUnique({ where: { id: parsed.data.targetId }, select: { id: true } })) return Response.json({ error: "Listing not found." }, { status: 404 });
    const report = await db.report.create({ data: { reporterUserId: identity.id, targetType: parsed.data.targetType, targetId: parsed.data.targetId, reason: parsed.data.reason, details: parsed.data.details } });
    await db.activityEvent.create({ data: { userId: identity.id, eventType: "report.submitted", summary: `Submitted a report about a ${parsed.data.targetType}.`, objectType: parsed.data.targetType, objectId: parsed.data.targetId } });
    return Response.json({ reportId: report.id, status: report.status }, { status: 201 });
  } catch (error) { return accessErrorResponse(error); }
}
