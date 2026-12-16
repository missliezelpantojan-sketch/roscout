import { NextRequest } from "next/server";
import { getPrisma } from "@/lib/prisma";
import { jsonWithBigInt } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Math.min(1000, Number(params.get("page") ?? 1) || 1));
  const pageSize = Math.max(1, Math.min(30, Number(params.get("pageSize") ?? 18) || 18));
  const category = params.get("category")?.trim().slice(0, 60);
  const search = params.get("q")?.trim().slice(0, 100);
  const minCcu = Math.max(0, Number(params.get("minCcu") ?? 0) || 0);
  const where = {
    eligibility: "QUALIFIED" as const,
    ...(category && category !== "all" ? { category: { equals: category, mode: "insensitive" as const } } : {}),
    ...(search ? { OR: [{ title: { contains: search, mode: "insensitive" as const } }, { creatorName: { contains: search, mode: "insensitive" as const } }] } : {}),
    ...(minCcu > 0 ? { currentCcu: { gte: BigInt(Math.floor(minCcu)) } } : {})
  };
  const db = getPrisma();
  const [games, total, categories] = await Promise.all([
    db.game.findMany({
      where,
      orderBy: [{ currentCcu: "desc" }, { lastObservedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        scoreRecords: { orderBy: { scoredAt: "desc" }, take: 1, select: { potential: true, confidence: true, factors: true, reasons: true, version: true, scoredAt: true } },
        discoveries: { take: 1, orderBy: { discoveredAt: "desc" }, select: { query: { select: { phrase: true } } } }
      }
    }),
    db.game.count({ where }),
    db.game.findMany({ where: { eligibility: "QUALIFIED", category: { not: null } }, distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } })
  ]);
  return jsonWithBigInt({
    data: games.map(({ scoreRecords, discoveries, ...game }) => ({ ...game, score: scoreRecords[0] ?? null, searchPhrase: discoveries[0]?.query.phrase ?? null })),
    page,
    pageSize,
    total,
    categories: categories.map((item) => item.category).filter((item): item is string => Boolean(item))
  }, { headers: { "cache-control": "private, max-age=20, stale-while-revalidate=60" } });
}
