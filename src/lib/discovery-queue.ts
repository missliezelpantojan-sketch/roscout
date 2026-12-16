import "server-only";
import { Queue } from "bullmq";
import { getRedis } from "@/lib/redis";

export const DISCOVERY_QUEUE_NAME = "rosc-discovery";
type QueueGlobal = typeof globalThis & { __roscDiscoveryQueue?: Queue };
const globalForQueue = globalThis as QueueGlobal;

export function getDiscoveryQueue(): Queue {
  if (!globalForQueue.__roscDiscoveryQueue) {
    globalForQueue.__roscDiscoveryQueue = new Queue(DISCOVERY_QUEUE_NAME, {
      connection: getRedis(),
      defaultJobOptions: {
        removeOnComplete: { age: 7 * 24 * 60 * 60, count: 5000 },
        removeOnFail: { age: 30 * 24 * 60 * 60, count: 10_000 }
      }
    });
  }
  return globalForQueue.__roscDiscoveryQueue;
}

export async function enqueueDiscoveryCycle(reason: "manual" | "scheduled" = "manual") {
  const queue = getDiscoveryQueue();
  const unique = `${reason}-${Math.floor(Date.now() / 60_000)}`;
  return queue.add("scan-cycle", { reason, requestedAt: new Date().toISOString() }, { jobId: `scan-cycle-${unique}` });
}
