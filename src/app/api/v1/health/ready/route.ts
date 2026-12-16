import { getPrisma } from "@/lib/prisma";
import { getRedis } from "@/lib/redis";

export const runtime = "nodejs";
export async function GET() {
  const checks = await Promise.allSettled([
    getPrisma().$queryRaw`SELECT 1`,
    getRedis().ping()
  ]);
  const database = checks[0].status === "fulfilled";
  const redis = checks[1].status === "fulfilled" && checks[1].value === "PONG";
  const ready = database && redis;
  return Response.json({ status: ready ? "ready" : "not_ready", checks: { database, redis } }, { status: ready ? 200 : 503, headers: { "cache-control": "no-store" } });
}
