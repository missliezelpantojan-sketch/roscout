import "server-only";
import { createHmac } from "node:crypto";
import { Resend } from "resend";
import { getServerEnv } from "@/lib/env";
import { getRedis } from "@/lib/redis";
import { getStoredIntegrationConfig, getStoredIntegrationSecret } from "@/lib/integration-secrets";

export type VerificationPurpose = "sign-in" | "email-verification" | "forget-password";

function destinationKey(email: string, purpose: VerificationPurpose): string {
  const pepper = getServerEnv().OTP_PEPPER;
  const digest = createHmac("sha256", pepper).update(email.trim().toLowerCase()).digest("hex");
  return `rosc:otp-cooldown:${purpose}:${digest}`;
}

async function reserveDelivery(email: string, purpose: VerificationPurpose): Promise<void> {
  const env = getServerEnv();
  const pepper = env.OTP_PEPPER;
  const digest = createHmac("sha256", pepper).update(email.trim().toLowerCase()).digest("hex");
  const day = new Date().toISOString().slice(0, 10);
  const redis = getRedis();
  const result = Number(await redis.eval(
    `local cooldown = redis.call('EXISTS', KEYS[1]);
     if cooldown == 1 then return -1 end;
     local addressCount = tonumber(redis.call('GET', KEYS[2]) or '0');
     local globalCount = tonumber(redis.call('GET', KEYS[3]) or '0');
     if addressCount >= tonumber(ARGV[1]) then return -2 end;
     if globalCount >= tonumber(ARGV[2]) then return -3 end;
     addressCount = redis.call('INCR', KEYS[2]);
     if addressCount == 1 then redis.call('EXPIRE', KEYS[2], 172800); end;
     globalCount = redis.call('INCR', KEYS[3]);
     if globalCount == 1 then redis.call('EXPIRE', KEYS[3], 172800); end;
     redis.call('SET', KEYS[1], '1', 'EX', 60, 'NX');
     return 1;`,
    3,
    destinationKey(email, purpose),
    `rosc:email-otp:daily:${day}:address:${digest}`,
    `rosc:email-otp:daily:${day}:global`,
    env.EMAIL_MAX_PER_ADDRESS_PER_DAY,
    env.EMAIL_GLOBAL_DAILY_LIMIT
  ));
  if (result === -1) throw new Error("A verification message was sent recently. Wait before requesting another code.");
  if (result === -2) throw new Error("The daily email-code limit for this address has been reached.");
  if (result === -3) throw new Error("RoScout email delivery is temporarily rate limited. Try again later.");
  if (result !== 1) throw new Error("Could not reserve a verification message. Try again later.");
}

export async function sendVerificationCode(input: { email: string; code: string; purpose: VerificationPurpose }): Promise<void> {
  const env = getServerEnv();
  const [storedKey, storedConfig] = await Promise.all([
    getStoredIntegrationSecret("resend"),
    getStoredIntegrationConfig<{ from?: string }>("resend")
  ]);
  const apiKey = storedKey ?? env.RESEND_API_KEY;
  const emailFrom = storedConfig?.from ?? env.EMAIL_FROM;
  if (!apiKey || !emailFrom) {
    throw new Error("Transactional email is not configured. Set RESEND_API_KEY and EMAIL_FROM.");
  }

  await reserveDelivery(input.email, input.purpose);

  const resend = new Resend(apiKey);
  const subject = input.purpose === "forget-password" ? "Reset your RoScout password" : input.purpose === "sign-in" ? "Your RoScout sign-in code" : "Verify your RoScout email";
  const action = input.purpose === "forget-password" ? "password reset" : input.purpose === "sign-in" ? "sign-in" : "email verification";
  const text = `Your RoScout ${action} code is ${input.code}. It expires in five minutes and can only be used once. If you did not request this code, you can ignore this email.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#18202c"><p>Use this code to complete ${action}:</p><p style="font-size:30px;letter-spacing:8px;font-weight:700">${input.code}</p><p>This code expires in five minutes and can only be used once.</p><p>If you did not request this code, you can ignore this email.</p></div>`;
  const { error } = await resend.emails.send({ from: emailFrom, to: input.email, subject, text, html });
  if (error) {
    console.error(JSON.stringify({ level: "error", event: "email.delivery.failed", provider: "resend", code: error.name }));
    throw new Error("Transactional email delivery failed.");
  }
}
