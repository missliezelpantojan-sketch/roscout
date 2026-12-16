import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

const updateSchema = z.object({ note: z.string().max(1000).nullable().optional(), collectionName: z.string().min(1).max(60).nullable().optional() }).refine((value) => value.note !== undefined || value.collectionName !== undefined);

export async function PATCH(request: Request, context: { params: Promise<{ entryId: string }> }) {
  try {
    const identity = await requireIdentity(request.headers);
    const { entryId } = await context.params;
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Check the updated watchlist details." }, { status: 400 });
    const db = getPrisma();
    const existing = await db.watchlistEntry.findFirst({ where: { id: entryId, userId: identity.id } });
    if (!existing) return Response.json({ error: "Watchlist entry not found." }, { status: 404 });
    let collectionId: string | null | undefined;
    if (parsed.data.collectionName !== undefined) {
      if (parsed.data.collectionName === null) collectionId = null;
      else collectionId = (await db.watchlistCollection.upsert({
        where: { userId_name: { userId: identity.id, name: parsed.data.collectionName } },
        create: { userId: identity.id, name: parsed.data.collectionName },
        update: {}
      })).id;
    }
    const updated = await db.watchlistEntry.update({
      where: { id: existing.id },
      data: { note: parsed.data.note, collectionId }
    });
    return Response.json({ data: updated });
  } catch (error) { return accessErrorResponse(error); }
}

export async function DELETE(request: Request, context: { params: Promise<{ entryId: string }> }) {
  try {
    const identity = await requireIdentity(request.headers);
    const { entryId } = await context.params;
    const db = getPrisma();
    const existing = await db.watchlistEntry.findFirst({ where: { id: entryId, userId: identity.id }, include: { game: { select: { title: true } } } });
    if (!existing) return Response.json({ error: "Watchlist entry not found." }, { status: 404 });
    await db.$transaction([
      db.watchlistEntry.delete({ where: { id: existing.id } }),
      db.activityEvent.create({ data: { userId: identity.id, eventType: "watchlist.removed", summary: `Removed ${existing.game.title} from your watchlist.`, objectType: "game", objectId: existing.gameId } })
    ]);
    return Response.json({ success: true });
  } catch (error) { return accessErrorResponse(error); }
}
