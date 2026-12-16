import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"]);
    const db = getPrisma();
    const [users, gameCount, qualifiedCount, sellers, listings, openReports, openAppeals, cases, recentErrors, scanner, heartbeat, integrations] = await Promise.all([
      db.user.count(),
      db.game.count(),
      db.game.count({ where: { eligibility: "QUALIFIED" } }),
      db.sellerProfile.groupBy({ by: ["status"], _count: { _all: true } }),
      db.sellerListing.groupBy({ by: ["status"], _count: { _all: true } }),
      db.report.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
      db.appeal.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
      db.moderationCase.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
      db.scanRun.findMany({ where: { status: { in: ["FAILED", "PARTIAL"] } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, source: true, status: true, errorCode: true, errorMessage: true, createdAt: true } }),
      db.scannerControl.findUnique({ where: { id: "global" } }),
      db.workerHeartbeat.findFirst({ orderBy: { lastSeenAt: "desc" }, select: { workerId: true, queueName: true, lastSeenAt: true } }),
      db.integrationCredential.findMany({ select: { provider: true, status: true, lastTestAt: true, lastSuccessAt: true, lastError: true, usage: true, rateLimitState: true } })
    ]);
    return Response.json({
      counts: { users, games: gameCount, qualifiedGames: qualifiedCount, openReports, openAppeals, openModerationCases: cases },
      sellers: sellers.map((row) => ({ status: row.status, count: row._count._all })),
      listings: listings.map((row) => ({ status: row.status, count: row._count._all })),
      recentErrors,
      scanner: { control: scanner, worker: heartbeat ? { ...heartbeat, alive: Date.now() - heartbeat.lastSeenAt.getTime() < 30_000 } : { alive: false } },
      integrations
    });
  } catch (error) { return accessErrorResponse(error); }
}
