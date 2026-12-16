import "server-only";
import Redis from "ioredis";
import { getServerEnv } from "@/lib/env";

type RedisGlobal = typeof globalThis & { __roscRedis?: Redis };
const globalForRedis = globalThis as RedisGlobal;

export function getRedis(): Redis {
  if (!globalForRedis.__roscRedis) {
    const env = getServerEnv();
    const client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true, lazyConnect: true });
    client.on("error", (error) => {
      console.error(JSON.stringify({ level: "error", event: "redis.connection.error", name: error.name }));
    });
    globalForRedis.__roscRedis = client;
  }
  return globalForRedis.__roscRedis;
}

export const redisSecondaryStorage = {
  async get(key: string): Promise<string | null> {
    return getRedis().get(key);
  },
  async getAndDelete(key: string): Promise<string | null> {
    const result = await getRedis().call("GETDEL", key);
    return typeof result === "string" ? result : null;
  },
  async set(key: string, value: string, ttl?: number): Promise<void> {
    if (ttl && ttl > 0) await getRedis().set(key, value, "EX", Math.ceil(ttl));
    else await getRedis().set(key, value);
  },
  async delete(key: string): Promise<void> {
    await getRedis().del(key);
  },
  async increment(key: string, ttl: number): Promise<number> {
    const result = await getRedis().eval(
      "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return n",
      1,
      key,
      Math.max(1, Math.ceil(ttl))
    );
    return Number(result);
  }
};
