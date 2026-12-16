import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { getAuth } from "@/lib/auth";
import { getRedis } from "@/lib/redis";
import { getIdentity, AccessError, accessErrorResponse } from "@/lib/request-auth";

export const runtime = "nodejs";

const bodySchema = z.object({ code: z.string().regex(/^\d{6}$/) });
export async function POST(request: Request) {
  try {
    const identity = await getIdentity(request.headers);
    if (!identity) throw new AccessError(401, "Sign in to continue.");
    if (!identity.roles.some((role) => ["OWNER", "ADMIN", "MODERATOR"].includes(role))) throw new AccessError(403, "You do not have permission to use privileged controls.");
    if (!identity.twoFactorEnabled) throw new AccessError(403, "Enable authenticator MFA before using privileged controls.");
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Enter the six-digit authenticator code." }, { status: 400 });
    const db = getPrisma();
    const rateKey = createHash("sha256").update(`${identity.id}:${identity.sessionId}`).digest("hex");
    const attempts = Number(await getRedis().eval("local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], 300); end; return n", 1, `rosc:admin-stepup-attempts:${rateKey}`));
    if (attempts > 5) throw new AccessError(429, "Authenticator verification limit reached. Try again in five minutes.");
    try {
      await getAuth().api.verifyTOTP({ body: { code: parsed.data.code }, headers: request.headers });
    } catch {
      await db.auditLog.create({ data: { actorUserId: identity.id, action: "admin.step_up.failed", targetType: "session", targetId: identity.sessionId, reason: "Authenticator verification failed.", outcome: "DENIED" } });
      return Response.json({ error: "Authenticator code is invalid or expired." }, { status: 401 });
    }
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await getRedis().set(`rosc:admin-stepup:${rateKey}`, tokenHash, "EX", 600);
    await getRedis().del(`rosc:admin-stepup-attempts:${rateKey}`);
    await db.auditLog.create({ data: { actorUserId: identity.id, action: "admin.step_up.succeeded", targetType: "session", targetId: identity.sessionId, reason: "Authenticator verified for privileged actions.", outcome: "SUCCESS" } });
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    const headers = new Headers({ "content-type": "application/json" });
    headers.append("set-cookie", `rosc_admin_stepup=${encodeURIComponent(token)}; Max-Age=600; Path=/api; HttpOnly; SameSite=Strict${secure}`);
    return new Response(JSON.stringify({ success: true, expiresInSeconds: 600 }), { status: 200, headers });
  } catch (error) { return accessErrorResponse(error); }
}
