import { createHmac } from "node:crypto";
import { CURRENT_POLICY_VERSIONS } from "@/content/policy-versions";
import { getAuth } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { getServerEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: Request): Promise<Response> {
  const pathname = new URL(request.url).pathname;
  if (request.method === "POST" && pathname.endsWith("/sign-up/email")) {
    let body: unknown;
    try {
      body = await request.clone().json();
    } catch {
      return new Response(JSON.stringify({ message: "Invalid registration request." }), { status: 400, headers: { "content-type": "application/json" } });
    }
    const accepted = typeof body === "object" && body !== null &&
      "termsAcceptedVersion" in body && body.termsAcceptedVersion === CURRENT_POLICY_VERSIONS.TERMS &&
      "privacyAcceptedVersion" in body && body.privacyAcceptedVersion === CURRENT_POLICY_VERSIONS.PRIVACY &&
      "cookieAcceptedVersion" in body && body.cookieAcceptedVersion === CURRENT_POLICY_VERSIONS.COOKIE;
    if (!accepted) {
      return new Response(JSON.stringify({ message: "Accept the current Terms, Privacy Notice, and Cookie Notice to register." }), { status: 400, headers: { "content-type": "application/json" } });
    }
  }
  const login = request.method === "POST" && pathname.endsWith("/sign-in/email");
  const appealEndpoint = pathname === "/api/v1/appeals" && (request.method === "GET" || request.method === "POST");
  const loginEmail = login ? await readEmail(request.clone()) : null;
  if (login && loginEmail) {
    const pepper = getServerEnv().OTP_PEPPER;
    const emailHash = createHmac("sha256", pepper).update(loginEmail).digest("hex");
    const failures = await getPrisma().loginEvent.count({ where: { emailHash, success: false, createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) } } });
    if (failures >= 5) return Response.json({ message: "For security, use email-code sign-in or wait before trying a password again." }, { status: 428 });
  }
  const activeSession = await getAuth().api.getSession({ headers: request.headers });
  if (activeSession) {
    const db = getPrisma();
    const account = await db.user.findUnique({ where: { id: activeSession.user.id }, select: { status: true, suspendedUntil: true } });
    if (account?.status === "SUSPENDED" && account.suspendedUntil && account.suspendedUntil <= new Date()) {
      await db.user.update({ where: { id: activeSession.user.id }, data: { status: "ACTIVE", suspendedUntil: null } });
    } else if (account && account.status !== "ACTIVE" && !appealEndpoint) {
      await db.session.deleteMany({ where: { userId: activeSession.user.id } });
      const headers = new Headers({ "content-type": "application/json" });
      headers.append("set-cookie", `better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
      headers.append("set-cookie", `__Secure-better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax; Secure`);
      return new Response(JSON.stringify({ message: "This account cannot sign in. Contact support if you believe this is an error." }), { status: 403, headers });
    }
  }
  if (request.method === "POST" && pathname.endsWith("/two-factor/disable") && activeSession) {
    const owner = await getPrisma().platformOwner.findUnique({ where: { singletonKey: "owner" }, select: { userId: true } });
    if (owner?.userId === activeSession.user.id) return new Response(JSON.stringify({ message: "Platform owner MFA cannot be disabled through self-service." }), { status: 403, headers: { "content-type": "application/json" } });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? "unknown";
  const userAgent = request.headers.get("user-agent")?.slice(0, 512) ?? null;
  const response = await getAuth().handler(request);
  if (login && loginEmail && response.ok) {
    const db = getPrisma();
    const account = await db.user.findUnique({ where: { email: loginEmail }, select: { id: true, status: true, suspendedUntil: true } });
    const expiredSuspension = account?.status === "SUSPENDED" && account.suspendedUntil && account.suspendedUntil <= new Date();
    if (expiredSuspension && account) await db.user.update({ where: { id: account.id }, data: { status: "ACTIVE", suspendedUntil: null } });
    else if (account && account.status !== "ACTIVE") {
      await recordLoginAttempt(loginEmail, ip, userAgent, true).catch(() => undefined);
      const headers = new Headers(response.headers);
      headers.set("content-type", "application/json");
      headers.delete("content-length");
      return new Response(JSON.stringify({ message: "This account is restricted. You can sign in here only to submit or view an appeal." }), { status: 403, headers });
    }
  }
  if (login && loginEmail) {
    await recordLoginAttempt(loginEmail, ip, userAgent, response.ok).catch((error) => {
      console.error(JSON.stringify({ level: "error", event: "auth.login_event_write_failed", code: error instanceof Error ? error.name : "unknown" }));
    });
  }
  return response;
}

async function readEmail(request: Request): Promise<string | null> {
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || !("email" in body) || typeof body.email !== "string") return null;
    return body.email.trim().toLowerCase().slice(0, 320);
  } catch { return null; }
}

async function recordLoginAttempt(email: string, ip: string, userAgent: string | null, success: boolean): Promise<void> {
  const db = getPrisma();
  const pepper = getServerEnv().OTP_PEPPER;
  const digest = (value: string) => createHmac("sha256", pepper).update(value).digest("hex");
  const emailHash = digest(email);
  const ipHash = digest(ip);
  const [user, failures, previousIp] = await Promise.all([
    db.user.findUnique({ where: { email }, select: { id: true } }),
    db.loginEvent.count({ where: { emailHash, success: false, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } }),
    db.loginEvent.findFirst({ where: { emailHash, success: true, ipHash: { not: ipHash }, createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }, select: { id: true } })
  ]);
  const riskFlags = [
    ...(failures >= 4 ? ["repeated_failures"] : []),
    ...(success && previousIp ? ["new_ip"] : [])
  ];
  await db.loginEvent.create({
    data: { userId: user?.id ?? null, emailHash, ipHash, userAgent, success, riskFlags }
  });
}

async function safeHandle(request: Request): Promise<Response> {
  try { return await handle(request); }
  catch (error) {
    const pathname = new URL(request.url).pathname;
    console.error(JSON.stringify({ level: "error", event: "auth.request.failed", path: pathname, code: error instanceof Error ? error.name : "unknown" }));
    const action = pathname.endsWith("/sign-up/email") ? "Registration" : "Account access";
    return Response.json({ message: `${action} is temporarily unavailable. Check /api/v1/health/ready for service status and setup requirements.` }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}

export const GET = safeHandle;
export const POST = safeHandle;
export const PUT = safeHandle;
export const PATCH = safeHandle;
export const DELETE = safeHandle;
