import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const db = getPrisma();
    const entries = await db.watchlistEntry.findMany({
      where: { userId: identity.id },
      include: { game: { include: { scoreRecords: { orderBy: { scoredAt: "desc" }, take: 1 } } }, collection: true },
      orderBy: { updatedAt: "desc" }
    });
    return jsonWithBigInt({ data: entries, userId: identity.id });
  } catch (error) { return accessErrorResponse(error); }
}

const createSchema = z.object({ gameId: z.string().min(8).max(32), note: z.string().max(1000).optional(), collectionName: z.string().min(1).max(60).optional() });

export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Check the saved game details and try again." }, { status: 400 });
    const db = getPrisma();
    const game = await db.game.findUnique({ where: { id: parsed.data.gameId }, select: { id: true, eligibility: true, title: true } });
    if (!game || game.eligibility !== "QUALIFIED") return Response.json({ error: "Only currently qualified opportunities can be saved." }, { status: 400 });
    const entry = await db.$transaction(async (tx) => {
      let collectionId: string | null = null;
      if (parsed.data.collectionName) {
        const collection = await tx.watchlistCollection.upsert({
          where: { userId_name: { userId: identity.id, name: parsed.data.collectionName } },
          create: { userId: identity.id, name: parsed.data.collectionName },
          update: {}
        });
        collectionId = collection.id;
      }
      const saved = await tx.watchlistEntry.upsert({
        where: { userId_gameId: { userId: identity.id, gameId: game.id } },
        create: { userId: identity.id, gameId: game.id, note: parsed.data.note, collectionId },
        update: { note: parsed.data.note, collectionId: collectionId ?? undefined }
      });
      await tx.activityEvent.create({ data: { userId: identity.id, eventType: "watchlist.saved", summary: `Saved ${game.title} to your watchlist.`, objectType: "game", objectId: game.id } });
      return saved;
    });
    return Response.json({ data: entry }, { status: 201 });
  } catch (error) { return accessErrorResponse(error); }
}
