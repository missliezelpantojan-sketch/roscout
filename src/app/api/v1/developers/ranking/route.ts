import { getPrisma } from "@/lib/prisma";
import { jsonWithBigInt } from "@/lib/json";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
  await requireIdentity(request.headers);
  const db = getPrisma();
  const ranked = await db.game.groupBy({
    by: ["creatorId", "creatorName"],
    where: { eligibility: "QUALIFIED", creatorId: { not: null }, creatorName: { not: null } },
    _sum: { currentCcu: true, totalVisits: true, favorites: true },
    _count: { _all: true },
    orderBy: [{ _sum: { currentCcu: "desc" } }, { creatorName: "asc" }],
    take: 100
  });
  const latest = await db.game.aggregate({ where: { eligibility: "QUALIFIED" }, _max: { lastObservedAt: true } });
  const observedAt = latest._max.lastObservedAt;
  return jsonWithBigInt({
    data: ranked.map((item, index) => ({ rank: index + 1, creatorId: item.creatorId, creatorName: item.creatorName, concurrentPlayers: item._sum.currentCcu, visits: item._sum.totalVisits, favorites: item._sum.favorites, qualifiedGames: item._count._all })),
    observedAt,
    basis: "Sum of public metrics for qualified RoScout-observed games; not a ranking of all Roblox developers or lifetime revenue."
  }, { headers: { "cache-control": "private, max-age=20, stale-while-revalidate=60" } });
  } catch (error) { return accessErrorResponse(error); }
}
