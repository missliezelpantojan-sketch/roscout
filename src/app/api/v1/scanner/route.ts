import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { getDiscoveryQueue, enqueueDiscoveryCycle } from "@/lib/discovery-queue";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { getServerEnv } from "@/lib/env";
import { isDiscoveryPolicyApproved, isRoTrendsPolicyApproved, ROTRENDS_DISCOVERY_SOURCE, WEB_DISCOVERY_SOURCE } from "@/lib/discovery-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"]);
    const db = getPrisma();
    const [control, heartbeat, runs, queries, queueCounts] = await Promise.all([
      db.scannerControl.findUnique({ where: { id: "global" } }),
      db.workerHeartbeat.findFirst({ where: { queueName: "rosc-discovery" }, orderBy: { lastSeenAt: "desc" } }),
      db.scanRun.findMany({ orderBy: { createdAt: "desc" }, take: 10, include: { query: { select: { phrase: true, category: true } } } }),
      db.discoveryQuery.findMany({ where: { active: true, source: { in: [WEB_DISCOVERY_SOURCE, ROTRENDS_DISCOVERY_SOURCE] } }, orderBy: [{ source: "asc" }, { category: "asc" }, { phrase: "asc" }] }),
      getDiscoveryQueue().getJobCounts("waiting", "active", "delayed", "failed")
    ]);
    const env = getServerEnv();
    const robloxEnabled = isDiscoveryPolicyApproved({ enabled: env.ROBLOX_WEB_DISCOVERY_ENABLED, reviewedAt: env.ROBLOX_DISCOVERY_REVIEWED_AT, policyVersion: env.ROBLOX_DISCOVERY_POLICY_VERSION });
    const rotrendsEnabled = isRoTrendsPolicyApproved({ enabled: env.ROTRENDS_DISCOVERY_ENABLED, reviewedAt: env.ROTRENDS_DISCOVERY_REVIEWED_AT, policyVersion: env.ROTRENDS_DISCOVERY_POLICY_VERSION });
    const discoveryEnabled = robloxEnabled || rotrendsEnabled;
    const heartbeatFresh = Boolean(heartbeat && Date.now() - heartbeat.lastSeenAt.getTime() < 30_000);
    return Response.json({
      control: control ?? { id: "global", state: "STOPPED", desiredState: "STOPPED" },
      worker: { alive: heartbeatFresh, lastSeenAt: heartbeat?.lastSeenAt ?? null, id: heartbeat?.workerId ?? null },
      discovery: {
        enabled: discoveryEnabled,
        policyVersion: discoveryEnabled ? [robloxEnabled ? env.ROBLOX_DISCOVERY_POLICY_VERSION : null, rotrendsEnabled ? env.ROTRENDS_DISCOVERY_POLICY_VERSION : null].filter(Boolean).join(", ") : null,
        source: WEB_DISCOVERY_SOURCE,
        reason: discoveryEnabled ? null : "Operator source-policy review is required before using discovery sources.",
        sources: [
          { source: ROTRENDS_DISCOVERY_SOURCE, enabled: rotrendsEnabled, policyVersion: rotrendsEnabled ? env.ROTRENDS_DISCOVERY_POLICY_VERSION : null, reason: rotrendsEnabled ? null : "RoTrends permission review is disabled or expired." },
          { source: WEB_DISCOVERY_SOURCE, enabled: robloxEnabled, policyVersion: robloxEnabled ? env.ROBLOX_DISCOVERY_POLICY_VERSION : null, reason: robloxEnabled ? null : "Roblox web search policy review is disabled or expired." }
        ]
      },
      queue: queueCounts,
      activeQueryCount: queries.length,
      recentRuns: runs
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return accessErrorResponse(error); }
}

const actionSchema = z.object({ action: z.enum(["start", "pause", "resume", "stop"]), reason: z.string().trim().min(5).max(500) });

export async function POST(request: Request) {
  try {
    const identity = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const parsed = actionSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose a scanner action and provide a reason of at least five characters." }, { status: 400 });
    const db = getPrisma();
    const before = await db.scannerControl.findUnique({ where: { id: "global" } });
    const transition = {
      start: { state: "STARTING" as const, desiredState: "RUNNING" as const },
      resume: { state: "STARTING" as const, desiredState: "RUNNING" as const },
      pause: { state: "PAUSING" as const, desiredState: "PAUSING" as const },
      stop: { state: "STOPPING" as const, desiredState: "STOPPED" as const }
    }[parsed.data.action];
    const next = await db.$transaction(async (tx) => {
      const control = await tx.scannerControl.upsert({
        where: { id: "global" },
        create: { id: "global", ...transition, updatedBy: identity.id },
        update: { ...transition, updatedBy: identity.id, lastError: null }
      });
      await tx.auditLog.create({
        data: {
          actorUserId: identity.id,
          action: `scanner.${parsed.data.action}`,
          targetType: "scanner",
          targetId: "global",
          reason: parsed.data.reason,
          before: before ? { state: before.state, desiredState: before.desiredState } : undefined,
          after: { state: control.state, desiredState: control.desiredState },
          outcome: "SUCCESS"
        }
      });
      return control;
    });
    if (parsed.data.action === "start" || parsed.data.action === "resume") await enqueueDiscoveryCycle("manual");
    return Response.json({ control: next, message: parsed.data.action === "start" ? "Scanner start requested." : `Scanner ${parsed.data.action} requested.` });
  } catch (error) { return accessErrorResponse(error); }
}
