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

  const accepted = await getRedis().set(destinationKey(input.email, input.purpose), "1", "EX", 60, "NX");
  if (accepted !== "OK") throw new Error("A verification message was sent recently. Wait before requesting another code.");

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
