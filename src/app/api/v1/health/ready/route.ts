import { getPrisma } from "@/lib/prisma";
import { getRedis } from "@/lib/redis";
import { getServerEnv, type ServerEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function configIssueNames(error: unknown): string[] {
  if (!error || typeof error !== "object" || !("issues" in error) || !Array.isArray(error.issues)) return ["server environment"];
  return [...new Set(error.issues.flatMap((issue) => {
    if (!issue || typeof issue !== "object" || !("path" in issue) || !Array.isArray(issue.path)) return [];
    return typeof issue.path[0] === "string" ? [issue.path[0]] : [];
  }))];
}

export async function GET() {
  let env: ServerEnv | null = null;
  let missingConfiguration: string[] = [];
  try { env = getServerEnv(); }
  catch (error) { missingConfiguration = configIssueNames(error); }
  if (!process.env.RESEND_API_KEY?.trim()) missingConfiguration.push("RESEND_API_KEY");
  if (!process.env.EMAIL_FROM?.trim()) missingConfiguration.push("EMAIL_FROM");

  let database = false;
  let redis = false;
  if (env) {
    const [databaseResult, redisResult] = await Promise.allSettled([
      getPrisma().$queryRaw`SELECT 1`,
      getRedis().ping()
    ]);
    database = databaseResult.status === "fulfilled";
    redis = redisResult.status === "fulfilled" && redisResult.value === "PONG";
  }
  const authConfiguration = env !== null;
  const verificationEmail = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
  const ready = database && redis && authConfiguration && verificationEmail;
  return Response.json({
    status: ready ? "ready" : "not_ready",
    checks: { database, redis, authConfiguration, verificationEmail },
    missingConfiguration: [...new Set(missingConfiguration)]
  }, { status: ready ? 200 : 503, headers: { "cache-control": "no-store" } });
}
