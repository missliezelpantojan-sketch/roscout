import { getPrisma } from "@/lib/prisma";
import { jsonWithBigInt } from "@/lib/json";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ gameId: string }> }) {
  try {
  await requireIdentity(_request.headers);
  const { gameId } = await context.params;
  if (!/^[a-z0-9]{8,32}$/i.test(gameId)) return Response.json({ error: "Game not found." }, { status: 404 });
  const db = getPrisma();
  const game = await db.game.findUnique({
    where: { id: gameId },
    include: {
      observations: { orderBy: { observedAt: "desc" }, take: 200 },
      scoreRecords: { orderBy: { scoredAt: "desc" }, take: 10 },
      exclusions: { orderBy: { createdAt: "desc" }, take: 20 },
      reviews: { orderBy: { reviewedAt: "desc" }, take: 10 }
    }
  });
  if (!game) return Response.json({ error: "Game not found." }, { status: 404 });
  return jsonWithBigInt({
    ...game,
    verified: Boolean(game.lastVerifiedAt),
    freshness: game.lastObservedAt ? { observedAt: game.lastObservedAt, ageSeconds: Math.max(0, Math.floor((Date.now() - game.lastObservedAt.getTime()) / 1000)) } : null
  }, { headers: { "cache-control": "private, max-age=15, stale-while-revalidate=45" } });
  } catch (error) { return accessErrorResponse(error); }
}
