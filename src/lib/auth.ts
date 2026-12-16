import "server-only";
import { createHmac } from "node:crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { emailOTP, twoFactor, username } from "better-auth/plugins";
import { getPrisma } from "@/lib/prisma";
import { getServerEnv } from "@/lib/env";
import { redisSecondaryStorage } from "@/lib/redis";
import { hashPassword, verifyPassword } from "@/lib/password";
import { sendVerificationCode, type VerificationPurpose } from "@/lib/email";
import { CURRENT_POLICY_VERSIONS, ensurePolicyDocuments } from "@/content/policies";

const RESERVED_OWNER_EMAIL = "davislyhubest@gmail.com";

function hashOtp(code: string): string {
  return createHmac("sha256", getServerEnv().OTP_PEPPER).update(code).digest("hex");
}

async function bootstrapOwner(user: { id: string; email: string; emailVerified: boolean }) {
  if (!user.emailVerified || user.email.trim().toLowerCase() !== RESERVED_OWNER_EMAIL) return;

  const db = getPrisma();
  try {
    await db.$transaction(async (tx) => {
      const current = await tx.platformOwner.findUnique({ where: { singletonKey: "owner" } });
      if (current) {
        if (current.userId !== user.id) {
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: "owner.bootstrap.denied",
              targetType: "user",
              targetId: user.id,
              reason: "A different owner is already provisioned.",
              outcome: "DENIED"
            }
          });
        }
        return;
      }

      await tx.platformOwner.create({ data: { singletonKey: "owner", userId: user.id } });
      await tx.roleAssignment.create({
        data: {
          userId: user.id,
          role: "OWNER",
          grantedBy: "system:owner-bootstrap",
          reason: "Verified reserved owner email."
        }
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "owner.bootstrap.provisioned",
          targetType: "user",
          targetId: user.id,
          reason: "Reserved email verified; single-owner bootstrap.",
          outcome: "SUCCESS"
        }
      });
    });
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) throw error;
    const existing = await db.platformOwner.findUnique({ where: { singletonKey: "owner" } });
    if (existing?.userId !== user.id) {
      await db.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "owner.bootstrap.denied",
          targetType: "user",
          targetId: user.id,
          reason: "Concurrent owner provisioning was already completed.",
          outcome: "DENIED"
        }
      });
    }
  }
}

function createAuth() {
  const env = getServerEnv();
  const db = getPrisma();

  return betterAuth({
    appName: "RoScout",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.APP_URL],
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    secondaryStorage: redisSecondaryStorage,
    verification: { storeInDatabase: true },
    rateLimit: {
      enabled: true,
      storage: "secondary-storage",
      window: 60,
      max: 40,
      customRules: {
        "/sign-up/email": { window: 60, max: 4 },
        "/sign-in/email": { window: 60, max: 8 },
        "/email-otp/send-verification-otp": { window: 60, max: 2 },
        "/email-otp/verify-email": { window: 60, max: 8 },
        "/email-otp/request-password-reset": { window: 60, max: 3 },
        "/email-otp/reset-password": { window: 60, max: 6 }
      }
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 12,
      storeSessionInDatabase: true,
      preserveSessionInDatabase: true
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/"
      }
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      password: { hash: hashPassword, verify: verifyPassword }
    },
    user: {
      // Account deletion is implemented by an authenticated app endpoint so it can
      // require recent authentication, record an audit event and protect the owner.
      deleteUser: { enabled: false },
      additionalFields: {
        termsAcceptedVersion: { type: "string", required: true, input: true },
        privacyAcceptedVersion: { type: "string", required: true, input: true },
        cookieAcceptedVersion: { type: "string", required: true, input: true }
      }
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 30,
        immutableUsername: true,
        usernameValidator: (value) => /^[a-zA-Z0-9_.]+$/.test(value)
      }),
      emailOTP({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        resendStrategy: "rotate",
        sendVerificationOnSignUp: true,
        overrideDefaultEmailVerification: true,
        storeOTP: { hash: async (otp) => hashOtp(otp) },
        async sendVerificationOTP({ email, otp, type }) {
          await sendVerificationCode({ email, code: otp, purpose: type as VerificationPurpose });
        }
      }),
      twoFactor({ issuer: "RoScout" })
    ],
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({ data: { ...user, email: user.email.trim().toLowerCase() } }),
          after: async (user) => {
            const extra = user as typeof user & {
              termsAcceptedVersion?: string;
              privacyAcceptedVersion?: string;
              cookieAcceptedVersion?: string;
              username?: string;
            };
            await ensurePolicyDocuments();
            await db.$transaction(async (tx) => {
              await tx.roleAssignment.createMany({
                data: [{ userId: user.id, role: "MEMBER", grantedBy: "system:signup", reason: "Default account role." }],
                skipDuplicates: true
              });
              const existingMembership = await tx.workspaceMember.findFirst({ where: { userId: user.id } });
              if (!existingMembership) {
                const workspace = await tx.workspace.create({ data: { name: `${extra.username ?? user.name}'s workspace` } });
                await tx.workspaceMember.create({ data: { workspaceId: workspace.id, userId: user.id, role: "owner" } });
              }
              const acceptedVersions = [
                ["TERMS", extra.termsAcceptedVersion ?? CURRENT_POLICY_VERSIONS.TERMS],
                ["PRIVACY", extra.privacyAcceptedVersion ?? CURRENT_POLICY_VERSIONS.PRIVACY],
                ["COOKIE", extra.cookieAcceptedVersion ?? CURRENT_POLICY_VERSIONS.COOKIE]
              ] as const;
              for (const [type, version] of acceptedVersions) {
                const policy = await tx.policyDocument.findUnique({ where: { type_version: { type, version } } });
                if (policy) {
                  await tx.policyAcceptance.createMany({ data: [{ userId: user.id, policyId: policy.id }], skipDuplicates: true });
                }
              }
            });
          }
        },
        update: { after: async (user) => bootstrapOwner(user) }
      }
    }
  });
}

type AuthInstance = ReturnType<typeof createAuth>;
let authInstance: AuthInstance | undefined;

export function getAuth(): AuthInstance {
  if (!authInstance) authInstance = createAuth();
  return authInstance;
}
