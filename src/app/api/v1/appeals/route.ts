import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
const appealSchema = z.object({ moderationId: z.string().min(8).max(32), reason: z.string().trim().min(20).max(2000) });
export async function GET(request: Request) {
  try {
    const identity = await requireIdentity(request.headers, true);
    const appeals = await getPrisma().appeal.findMany({ where: { userId: identity.id }, orderBy: { submittedAt: "desc" }, take: 50 });
    const cases = await getPrisma().moderationCase.findMany({ where: { targetUserId: identity.id, status: { in: ["OPEN", "UNDER_REVIEW"] } }, orderBy: { openedAt: "desc" }, take: 50, select: { id: true, reason: true, openedAt: true, subjectType: true, actions: { orderBy: { createdAt: "desc" }, take: 1, select: { action: true, createdAt: true, reason: true } } } });
    return Response.json({ data: appeals, cases, accountStatus: identity.status });
  } catch (error) { return accessErrorResponse(error); }
}
export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers, true);
    const parsed = appealSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide a moderation case and appeal reason." }, { status: 400 });
    const db = getPrisma();
    const moderationCase = await db.moderationCase.findFirst({ where: { id: parsed.data.moderationId, targetUserId: identity.id, status: { in: ["OPEN", "UNDER_REVIEW"] } } });
    if (!moderationCase) return Response.json({ error: "No open moderation case was found for this account." }, { status: 404 });
    const existing = await db.appeal.findFirst({ where: { userId: identity.id, moderationId: moderationCase.id, status: { in: ["OPEN", "UNDER_REVIEW"] } }, select: { id: true } });
    if (existing) return Response.json({ error: "An appeal for this case is already waiting for review." }, { status: 409 });
    const appeal = await db.appeal.create({ data: { userId: identity.id, moderationId: moderationCase.id, reason: parsed.data.reason } });
    await db.activityEvent.create({ data: { userId: identity.id, eventType: "appeal.submitted", summary: "Submitted an appeal for review.", objectType: "appeal", objectId: appeal.id } });
    return Response.json({ data: appeal }, { status: 201 });
  } catch (error) { return accessErrorResponse(error); }
}
