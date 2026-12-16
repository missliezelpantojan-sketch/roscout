import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  APP_URL: z.string().url(),
  OTP_PEPPER: z.string().min(32),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  EMAIL_MAX_PER_ADDRESS_PER_DAY: z.coerce.number().int().min(1).max(100).default(10),
  EMAIL_GLOBAL_DAILY_LIMIT: z.coerce.number().int().min(1).max(100_000).default(5000),
  INTEGRATION_ENCRYPTION_KEY: z.string().optional(),
  ROBLOX_WEB_DISCOVERY_ENABLED: z.enum(["true", "false"]).default("false"),
  ROBLOX_DISCOVERY_REVIEWED_AT: z.string().optional(),
  ROBLOX_DISCOVERY_POLICY_VERSION: z.string().optional(),
  ROBLOX_REQUESTS_PER_MINUTE: z.coerce.number().int().min(1).max(120).default(30),
  ROBLOX_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  ROTRENDS_DISCOVERY_ENABLED: z.enum(["true", "false"]).default("false"),
  ROTRENDS_DISCOVERY_REVIEWED_AT: z.string().optional(),
  ROTRENDS_DISCOVERY_POLICY_VERSION: z.string().optional(),
  ROTRENDS_REQUESTS_PER_MINUTE: z.coerce.number().int().min(1).max(30).default(6),
  AI_PROVIDER: z.enum(["disabled", "openai"]).default("disabled"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().min(3).max(100).optional(),
  AI_MAX_REVIEWS_PER_DAY: z.coerce.number().int().min(0).max(1000).default(30),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("true")
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
let cachedEnv: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  if (!cachedEnv) {
    const input = { ...process.env };
    for (const key of ["RESEND_API_KEY", "EMAIL_FROM", "INTEGRATION_ENCRYPTION_KEY", "ROBLOX_DISCOVERY_REVIEWED_AT", "ROBLOX_DISCOVERY_POLICY_VERSION", "ROTRENDS_DISCOVERY_REVIEWED_AT", "ROTRENDS_DISCOVERY_POLICY_VERSION", "OPENAI_API_KEY", "OPENAI_MODEL", "S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const) {
      if (input[key] === "") input[key] = undefined;
    }
    cachedEnv = serverEnvSchema.parse(input);
  }
  return cachedEnv;
}
