import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getPrisma } from "@/lib/prisma";
import { getServerEnv } from "@/lib/env";

function encryptionKey(): Buffer {
  const value = getServerEnv().INTEGRATION_ENCRYPTION_KEY;
  if (!value) throw new Error("INTEGRATION_ENCRYPTION_KEY is required to store provider credentials.");
  const base64 = Buffer.from(value, "base64");
  const hex = /^[a-fA-F0-9]{64}$/.test(value) ? Buffer.from(value, "hex") : undefined;
  const key = hex ?? (base64.length === 32 ? base64 : Buffer.alloc(0));
  if (key.length !== 32) throw new Error("INTEGRATION_ENCRYPTION_KEY must encode exactly 32 random bytes as base64 or 64 hex characters.");
  return key;
}

export function encryptSecret(plainText: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(envelope: string): string {
  const [version, ivValue, tagValue, encryptedValue] = envelope.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw new Error("Stored integration credential has an unsupported encryption format.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
}

export async function getStoredIntegrationSecret(provider: string): Promise<string | null> {
  const record = await getPrisma().integrationCredential.findUnique({ where: { provider }, select: { encryptedSecret: true } });
  return record?.encryptedSecret ? decryptSecret(record.encryptedSecret) : null;
}

export async function getStoredIntegrationConfig<T extends Record<string, unknown>>(provider: string): Promise<T | null> {
  const record = await getPrisma().integrationCredential.findUnique({ where: { provider }, select: { config: true } });
  return record?.config && typeof record.config === "object" && !Array.isArray(record.config) ? record.config as T : null;
}
