import { randomUUID } from "node:crypto";
import { Worker, type Job } from "bullmq";
import { getPrisma } from "@/lib/prisma";
import { getRedis } from "@/lib/redis";
import { DISCOVERY_QUEUE_NAME, getDiscoveryQueue } from "@/lib/discovery-queue";
import { fetchGameDetails, fetchGameThumbnails, RobloxProviderError, searchGamesExperimental } from "@/lib/roblox-public";
import { ingestRobloxGame } from "@/lib/game-ingest";
import { DEFAULT_DISCOVERY_QUERIES, WEB_DISCOVERY_SOURCE } from "@/lib/discovery-config";
import { getServerEnv } from "@/lib/env";

type DiscoveryQueryJob = { queryId: string; scanRunId: string; cycleId: string; rateRetry?: number };
const workerId = `rosc-worker-${process.pid}-${randomUUID().slice(0, 8)}`;
const db = getPrisma();
const redis = getRedis();
const queue = getDiscoveryQueue();
let pulseBusy = false;
let worker: Worker | undefined;

async function updateScannerFromDesiredState(): Promise<void> {
  if (pulseBusy) return;
  pulseBusy = true;
  try {
    const control = await db.scannerControl.upsert({
      where: { id: "global" },
      create: { id: "global", state: "STOPPED", desiredState: "STOPPED" },
      update: {}
    });
    await db.workerHeartbeat.upsert({
      where: { id: workerId },
      create: { id: workerId, workerId, queueName: DISCOVERY_QUEUE_NAME, lastSeenAt: new Date(), details: { pid: process.pid } },
      update: { lastSeenAt: new Date(), details: { pid: process.pid } }
    });

    if (control.desiredState === "RUNNING") {
      if (control.state === "STARTING" || control.state === "STOPPED" || control.state === "STOPPING") {
        await db.scannerControl.update({ where: { id: "global" }, data: { state: "RUNNING", leaseOwner: workerId, leaseExpiresAt: new Date(Date.now() + 30_000) } });
      } else {
        await db.scannerControl.update({ where: { id: "global" }, data: { leaseOwner: workerId, leaseExpiresAt: new Date(Date.now() + 30_000) } });
      }
    } else if (control.desiredState === "PAUSING") {
      await db.scannerControl.update({ where: { id: "global" }, data: { state: "PAUSING", leaseOwner: workerId, leaseExpiresAt: new Date(Date.now() + 30_000) } });
    } else if (control.state === "STOPPING") {
      const active = await queue.getActiveCount();
      await db.scannerControl.update({
        where: { id: "global" },
        data: active === 0 ? { state: "STOPPED", leaseOwner: null, leaseExpiresAt: null } : { state: "STOPPING", leaseOwner: workerId, leaseExpiresAt: new Date(Date.now() + 30_000) }
      });
    } else if (control.state === "STOPPED") {
      await db.scannerControl.update({ where: { id: "global" }, data: { leaseOwner: null, leaseExpiresAt: null } });
    }
  } catch (error) {
    console.error(JSON.stringify({ level: "error", event: "scanner.heartbeat.failed", code: error instanceof Error ? error.name : "unknown" }));
  } finally { pulseBusy = false; }
}

async function queueCycle(job: Job): Promise<{ queued: number }> {
  const control = await db.scannerControl.findUnique({ where: { id: "global" } });
  if (control?.desiredState !== "RUNNING") return { queued: 0 };
  const env = getServerEnv();
  const reviewedAt = env.ROBLOX_DISCOVERY_REVIEWED_AT ? new Date(env.ROBLOX_DISCOVERY_REVIEWED_AT) : null;
  const reviewValid = reviewedAt && !Number.isNaN(reviewedAt.getTime()) && reviewedAt.getTime() <= Date.now() && Date.now() - reviewedAt.getTime() <= 180 * 24 * 60 * 60 * 1000;
  if (env.ROBLOX_WEB_DISCOVERY_ENABLED !== "true" || !reviewValid || !env.ROBLOX_DISCOVERY_POLICY_VERSION) {
    await db.scannerControl.update({ where: { id: "global" }, data: { state: "DEGRADED", lastError: "DISCOVERY_DISABLED" } });
    return { queued: 0 };
  }
  const queries = await db.discoveryQuery.findMany({ where: { active: true, source: "roblox-web-search-experimental" }, orderBy: [{ weight: "desc" }, { createdAt: "asc" }], take: 100 });
  const cycleId = String(job.id ?? `${Date.now()}`);
  let queued = 0;
  for (const [index, query] of queries.entries()) {
    const run = await db.scanRun.create({ data: { status: "QUEUED", source: query.source, queryId: query.id } });
    await queue.add("query-run", { queryId: query.id, scanRunId: run.id, cycleId } satisfies DiscoveryQueryJob, {
      jobId: `query-${query.id}-${cycleId}`,
      delay: index * 2500,
      attempts: 4,
      backoff: { type: "exponential", delay: 5000 }
    });
    queued += 1;
  }
  return { queued };
}

async function runQuery(job: Job<DiscoveryQueryJob>): Promise<{ seen: number; updated: number; excluded: number; reviewed: number }> {
  const { queryId, scanRunId, rateRetry = 0 } = job.data;
  const control = await db.scannerControl.findUnique({ where: { id: "global" } });
  if (control?.desiredState !== "RUNNING") {
    await db.scanRun.update({ where: { id: scanRunId }, data: { status: "CANCELLED", endedAt: new Date(), errorCode: "SCANNER_NOT_RUNNING" } });
    return { seen: 0, updated: 0, excluded: 0, reviewed: 0 };
  }
  const query = await db.discoveryQuery.findUnique({ where: { id: queryId } });
  if (!query || !query.active) {
    await db.scanRun.update({ where: { id: scanRunId }, data: { status: "CANCELLED", endedAt: new Date(), errorCode: "QUERY_INACTIVE" } });
    return { seen: 0, updated: 0, excluded: 0, reviewed: 0 };
  }

  await db.scanRun.update({ where: { id: scanRunId }, data: { status: "RUNNING", startedAt: new Date() } });
  try {
    const universeIds = await searchGamesExperimental(query.phrase);
    const [games, thumbnails] = await Promise.all([fetchGameDetails(universeIds), fetchGameThumbnails(universeIds)]);
    let updated = 0;
    let excluded = 0;
    let reviewed = 0;
    for (const game of games) {
      const currentControl = await db.scannerControl.findUnique({ where: { id: "global" }, select: { desiredState: true } });
      if (currentControl?.desiredState !== "RUNNING") break;
      const result = await ingestRobloxGame({
        game,
        thumbnailUrl: thumbnails.get(game.id),
        discoverySource: query.source,
        queryPhrase: query.phrase,
        discoveryQueryId: query.id,
        category: query.category,
        scanRunId
      });
      updated += 1;
      if (result.classification.decision === "EXCLUDED") excluded += 1;
      if (result.classification.decision === "NEEDS_REVIEW" || result.classification.decision === "INSUFFICIENT_DATA") reviewed += 1;
    }
    await db.$transaction([
      db.scanRun.update({ where: { id: scanRunId }, data: { status: "SUCCEEDED", endedAt: new Date(), candidatesSeen: universeIds.length, gamesUpdated: updated, excludedCount: excluded, reviewCount: reviewed } }),
      db.discoveryQuery.update({ where: { id: query.id }, data: { lastRunAt: new Date(), resultCount: universeIds.length, errorCount: 0 } }),
      db.scannerControl.updateMany({ where: { id: "global", desiredState: "RUNNING", state: { not: "ERROR" } }, data: { state: "RUNNING", lastError: null } })
    ]);
    return { seen: universeIds.length, updated, excluded, reviewed };
  } catch (error) {
    const providerError = error instanceof RobloxProviderError ? error : null;
    if (providerError?.status === 429 && rateRetry < 2) {
      const retryAfter = new Date(Date.now() + Math.min(providerError.retryAfterMs || 60_000, 15 * 60_000));
      const retryRun = await db.scanRun.create({ data: { status: "QUEUED", source: query.source, queryId: query.id, retryAfter } });
      await queue.add("query-run", { ...job.data, scanRunId: retryRun.id, rateRetry: rateRetry + 1 }, {
        jobId: `query-${query.id}-${job.data.cycleId}-retry${rateRetry + 1}`,
        delay: retryAfter.getTime() - Date.now(),
        attempts: 1
      });
      await db.scanRun.update({ where: { id: scanRunId }, data: { status: "PARTIAL", endedAt: new Date(), errorCode: providerError.code, errorMessage: "Provider rate limit received; a bounded retry was scheduled.", retryAfter } });
      return { seen: 0, updated: 0, excluded: 0, reviewed: 0 };
    }
    const finalAttempt = job.attemptsMade >= Number(job.opts.attempts ?? 1) - 1;
    const code = providerError?.code ?? "PROVIDER_ERROR";
    if (finalAttempt || providerError?.code === "DISCOVERY_DISABLED" || providerError?.code === "DISCOVERY_REVIEW_EXPIRED") {
      await db.$transaction([
        db.scanRun.update({ where: { id: scanRunId }, data: { status: "FAILED", endedAt: new Date(), errorCode: code, errorMessage: providerError?.message ?? "Discovery provider request failed." } }),
        db.discoveryQuery.update({ where: { id: query.id }, data: { errorCount: { increment: 1 } } }),
        db.scannerControl.updateMany({ where: { id: "global", desiredState: "RUNNING" }, data: { state: "DEGRADED", lastError: code } })
      ]);
      return { seen: 0, updated: 0, excluded: 0, reviewed: 0 };
    }
    throw error;
  }
}

async function runJob(job: Job) {
  if (job.name === "scan-cycle") return queueCycle(job);
  if (job.name === "query-run") return runQuery(job as Job<DiscoveryQueryJob>);
  throw new Error(`Unknown job type: ${job.name}`);
}

async function main() {
  if (redis.status === "wait") await redis.connect();
  await db.discoveryQuery.createMany({
    data: DEFAULT_DISCOVERY_QUERIES.map(([phrase, category]) => ({ phrase, category, source: WEB_DISCOVERY_SOURCE, createdBy: "system:discovery-defaults" })),
    skipDuplicates: true
  });
  await queue.upsertJobScheduler("discovery-every-six-hours", { every: 6 * 60 * 60 * 1000 }, {
    name: "scan-cycle",
    data: { reason: "scheduled" },
    opts: { removeOnComplete: { age: 7 * 24 * 60 * 60, count: 5000 } }
  });
  worker = new Worker(DISCOVERY_QUEUE_NAME, runJob, {
    connection: redis,
    concurrency: 2,
    lockDuration: 60_000,
    stalledInterval: 30_000,
    maxStalledCount: 1
  });
  worker.on("failed", (job, error) => {
    console.error(JSON.stringify({ level: "error", event: "scanner.job.failed", jobId: job?.id, jobName: job?.name, code: error instanceof RobloxProviderError ? error.code : error.name }));
  });
  worker.on("error", (error) => console.error(JSON.stringify({ level: "error", event: "scanner.worker.error", code: error.name })));
  await updateScannerFromDesiredState();
  setInterval(() => void updateScannerFromDesiredState(), 5000).unref();
  console.log(JSON.stringify({ level: "info", event: "scanner.worker.started", workerId, queue: DISCOVERY_QUEUE_NAME }));
}

void main().catch((error) => {
  console.error(JSON.stringify({ level: "fatal", event: "scanner.worker.start_failed", code: error instanceof Error ? error.name : "unknown" }));
  process.exitCode = 1;
});

const shutdown = async () => {
  await worker?.close();
  await queue.close();
  await redis.quit();
  await db.$disconnect();
  process.exit(0);
};
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
