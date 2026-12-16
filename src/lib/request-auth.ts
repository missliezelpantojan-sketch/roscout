import { createHash } from "node:crypto";
import "server-only";
import { getAuth } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { getRedis } from "@/lib/redis";

export type AuthenticatedIdentity = {
  id: string;
  email: string;
  username: string | null;
  name: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  status: "ACTIVE" | "SUSPENDED" | "BANNED" | "DELETED";
  roles: string[];
  sessionId: string;
};

export class AccessError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function getIdentity(headers: Headers, allowRestricted = false): Promise<AuthenticatedIdentity | null> {
  const session = await getAuth().api.getSession({ headers });
  if (!session) return null;
  const db = getPrisma();
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true, email: true, username: true, name: true, emailVerified: true,
      twoFactorEnabled: true, status: true,
      roles: { where: { revokedAt: null }, select: { role: true } },
      ownerRecord: { select: { singletonKey: true } }
    }
  });
  const appealEligibleStatus = user?.status === "SUSPENDED" || user?.status === "BANNED";
  if (!user || (user.status !== "ACTIVE" && !(allowRestricted && appealEligibleStatus))) return null;
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.name,
    emailVerified: user.emailVerified,
    twoFactorEnabled: user.twoFactorEnabled,
    status: user.status,
    roles: [...new Set([...user.roles.map((item) => item.role), ...(user.ownerRecord ? ["OWNER"] : [])])],
    sessionId: session.session.id
  };
}

export async function requireIdentity(headers: Headers, allowRestricted = false): Promise<AuthenticatedIdentity> {
  const identity = await getIdentity(headers, allowRestricted);
  if (!identity) throw new AccessError(401, "Sign in to continue.");
  return identity;
}

function stepUpCookie(headers: Headers): string | null {
  const raw = headers.get("cookie") ?? "";
  const item = raw.split(";").map((part) => part.trim()).find((part) => part.startsWith("rosc_admin_stepup="));
  return item ? decodeURIComponent(item.slice("rosc_admin_stepup=".length)) : null;
}

export async function requirePrivilegedIdentity(headers: Headers, allowedRoles: string[] = ["OWNER", "ADMIN", "MODERATOR"], requireStepUp = false): Promise<AuthenticatedIdentity> {
  const identity = await requireIdentity(headers);
  if (!identity.roles.some((role) => allowedRoles.includes(role))) throw new AccessError(403, "You do not have permission to perform this action.");
  if (!identity.twoFactorEnabled) throw new AccessError(403, "Enable authenticator MFA before using privileged controls.");
  if (requireStepUp) {
    const token = stepUpCookie(headers);
    if (!token || token.length > 128) throw new AccessError(403, "Verify your authenticator code before this privileged action.");
    const sessionKey = createHash("sha256").update(`${identity.id}:${identity.sessionId}`).digest("hex");
    const stored = await getRedis().get(`rosc:admin-stepup:${sessionKey}`);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    if (!stored || stored !== tokenHash) throw new AccessError(403, "Verify your authenticator code before this privileged action.");
  }
  return identity;
}

export function accessErrorResponse(error: unknown): Response {
  if (error instanceof AccessError) return Response.json({ error: error.message }, { status: error.status });
  console.error(JSON.stringify({ level: "error", event: "api.request.failed", code: error instanceof Error ? error.name : "unknown" }));
  return Response.json({ error: "The request could not be completed." }, { status: 500 });
}
