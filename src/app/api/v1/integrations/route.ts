import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { getServerEnv } from "@/lib/env";
import { encryptSecret } from "@/lib/integration-secrets";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

const providers = ["resend", "openai", "discord", "roblox-open-cloud"] as const;

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER"]);
    const [records, env] = await Promise.all([getPrisma().integrationCredential.findMany(), Promise.resolve(getServerEnv())]);
    const byProvider = new Map(records.map((item) => [item.provider, item]));
    const environmentConfigured = {
      resend: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
      openai: Boolean(env.OPENAI_API_KEY && env.OPENAI_MODEL),
      discord: false,
      "roblox-open-cloud": false
    };
    return Response.json({ data: providers.map((provider) => {
      const record = byProvider.get(provider);
      const config = record?.config && typeof record.config === "object" && !Array.isArray(record.config) ? record.config as Record<string, unknown> : {};
      return {
        provider,
        configured: Boolean(record?.encryptedSecret || environmentConfigured[provider]),
        configuredFrom: record?.encryptedSecret ? "database" : environmentConfigured[provider] ? "environment" : "none",
        status: record?.status ?? "NOT_CONFIGURED",
        lastTestAt: record?.lastTestAt ?? null,
        lastSuccessAt: record?.lastSuccessAt ?? null,
        lastError: record?.lastError ?? null,
        config: Object.fromEntries(Object.entries(config).filter(([key]) => key !== "webhookUrl" && key !== "secret")),
        usage: record?.usage ?? null,
        rateLimitState: record?.rateLimitState ?? null
      };
    }) });
  } catch (error) { return accessErrorResponse(error); }
}

const mutationSchema = z.object({
  provider: z.enum(providers),
  action: z.enum(["save", "rotate", "test", "disconnect"]),
  secret: z.string().max(4096).optional(),
  model: z.string().trim().min(3).max(100).optional(),
  from: z.string().trim().min(5).max(180).optional(),
  reason: z.string().trim().min(8).max(500)
});

async function testProvider(provider: typeof providers[number], secret: string): Promise<{ ok: boolean; code: string }> {
  let url: string;
  let headers: Record<string, string>;
  if (provider === "resend") { url = "https://api.resend.com/domains"; headers = { authorization: `Bearer ${secret}` }; }
  else if (provider === "openai") { url = "https://api.openai.com/v1/models"; headers = { authorization: `Bearer ${secret}` }; }
  else if (provider === "discord") {
    const webhook = new URL(secret);
    if (webhook.protocol !== "https:" || !["discord.com", "discordapp.com"].includes(webhook.hostname) || !webhook.pathname.startsWith("/api/webhooks/")) return { ok: false, code: "INVALID_WEBHOOK_URL" };
    url = webhook.toString(); headers = {};
  } else {
    return { ok: false, code: "RESOURCE_SCOPE_REQUIRED" };
  }
  try {
    const response = await fetch(url, { method: "GET", headers, redirect: "error", signal: AbortSignal.timeout(12_000), cache: "no-store" });
    return { ok: response.ok, code: response.ok ? "OK" : `HTTP_${response.status}` };
  } catch (error) { return { ok: false, code: error instanceof Error && error.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR" }; }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePrivilegedIdentity(request.headers, ["OWNER"], true);
    const parsed = mutationSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Check the provider, action, credentials, and reason." }, { status: 400 });
    const db = getPrisma();
    const existing = await db.integrationCredential.findUnique({ where: { provider: parsed.data.provider } });
    if (parsed.data.action === "disconnect") {
      const record = await db.integrationCredential.upsert({
        where: { provider: parsed.data.provider },
        create: { provider: parsed.data.provider, status: "NOT_CONFIGURED", encryptedSecret: null, config: Prisma.DbNull },
        update: { status: "NOT_CONFIGURED", encryptedSecret: null, config: Prisma.DbNull, lastError: null, updatedBy: actor.id }
      });
      await db.auditLog.create({ data: { actorUserId: actor.id, action: "integration.disconnected", targetType: "integration", targetId: parsed.data.provider, reason: parsed.data.reason, before: { status: existing?.status ?? "NOT_CONFIGURED" }, after: { status: record.status }, outcome: "SUCCESS" } });
      return Response.json({ provider: record.provider, status: record.status });
    }

    if (parsed.data.action === "save" || parsed.data.action === "rotate") {
      const secret = parsed.data.secret?.trim();
      if (!secret) return Response.json({ error: "Enter a new credential." }, { status: 400 });
      const config: Record<string, unknown> = {};
      if (parsed.data.provider === "openai") {
        const model = parsed.data.model?.trim() ?? (existing?.config && typeof existing.config === "object" && !Array.isArray(existing.config) && "model" in existing.config ? String(existing.config.model) : getServerEnv().OPENAI_MODEL);
        if (!model) return Response.json({ error: "Choose an OpenAI model." }, { status: 400 });
        config.model = model;
      }
      if (parsed.data.provider === "resend") {
        const from = parsed.data.from?.trim() ?? (existing?.config && typeof existing.config === "object" && !Array.isArray(existing.config) && "from" in existing.config ? String(existing.config.from) : getServerEnv().EMAIL_FROM);
        if (!from || !/^[^<>]+\s*<[^<>@\s]+@[^<>@\s]+>$/.test(from)) return Response.json({ error: "Provide a sender address such as RoScout <verify@example.com>." }, { status: 400 });
        config.from = from;
      }
      await db.integrationCredential.upsert({
        where: { provider: parsed.data.provider },
        create: { provider: parsed.data.provider, status: "NOT_CONFIGURED", encryptedSecret: encryptSecret(secret), keyVersion: "aes-256-gcm-v1", config: config as Prisma.InputJsonValue, updatedBy: actor.id },
        update: { status: "NOT_CONFIGURED", encryptedSecret: encryptSecret(secret), keyVersion: "aes-256-gcm-v1", config: config as Prisma.InputJsonValue, lastError: null, updatedBy: actor.id }
      });
      await db.auditLog.create({ data: { actorUserId: actor.id, action: parsed.data.action === "rotate" ? "integration.credential.rotated" : "integration.credential.updated", targetType: "integration", targetId: parsed.data.provider, reason: parsed.data.reason, after: { credentialChanged: true, provider: parsed.data.provider }, outcome: "SUCCESS" } });
      return Response.json({ provider: parsed.data.provider, status: "NOT_CONFIGURED", message: "Credential stored encrypted. Test the connection before relying on it." });
    }

    const env = getServerEnv();
    const stored = existing?.encryptedSecret;
    const secret = stored ? (await import("@/lib/integration-secrets")).decryptSecret(stored) : parsed.data.provider === "resend" ? env.RESEND_API_KEY : parsed.data.provider === "openai" ? env.OPENAI_API_KEY : undefined;
    if (!secret) return Response.json({ error: "No credential is configured for this provider." }, { status: 400 });
    const result = await testProvider(parsed.data.provider, secret);
    const status = parsed.data.provider === "roblox-open-cloud" ? "PERMISSION_MISSING" : result.ok ? "CONNECTED" : "ERROR";
    const record = await db.integrationCredential.upsert({
      where: { provider: parsed.data.provider },
      create: { provider: parsed.data.provider, status, lastTestAt: new Date(), lastSuccessAt: result.ok ? new Date() : null, lastError: result.ok ? null : result.code, updatedBy: actor.id },
      update: { status, lastTestAt: new Date(), lastSuccessAt: result.ok ? new Date() : existing?.lastSuccessAt, lastError: result.ok ? null : result.code, updatedBy: actor.id }
    });
    await db.auditLog.create({ data: { actorUserId: actor.id, action: "integration.connection.tested", targetType: "integration", targetId: parsed.data.provider, reason: parsed.data.reason, after: { status, resultCode: result.code }, outcome: result.ok ? "SUCCESS" : "FAILED" } });
    return Response.json({ provider: record.provider, status: record.status, resultCode: result.code, message: result.ok ? "Read-only connection test succeeded." : parsed.data.provider === "roblox-open-cloud" ? "Open Cloud tests need a configured, authorized resource scope." : "Connection test failed. Check the credential and provider status." }, { status: result.ok || parsed.data.provider === "roblox-open-cloud" ? 200 : 502 });
  } catch (error) { return accessErrorResponse(error); }
}
