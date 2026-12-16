import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getServerEnv } from "@/lib/env";

type PrismaGlobal = typeof globalThis & { __roscPrisma?: PrismaClient };
const globalForPrisma = globalThis as PrismaGlobal;

function createPrismaClient() {
  const env = getServerEnv();
  const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
  return new PrismaClient({ adapter, log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"] });
}

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.__roscPrisma) globalForPrisma.__roscPrisma = createPrismaClient();
  return globalForPrisma.__roscPrisma;
}
