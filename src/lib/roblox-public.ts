import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getServerEnv } from "@/lib/env";
import { getRedis } from "@/lib/redis";

export class RobloxProviderError extends Error {
  constructor(message: string, readonly code: string, readonly retryAfterMs = 0, readonly status?: number) {
    super(message);
    this.name = "RobloxProviderError";
  }
}

const CreatorSchema = z.object({ id: z.number().int().positive().optional(), name: z.string().optional(), type: z.string().optional() }).passthrough();
const GameSchema = z.object({
  id: z.number().int().positive(),
  rootPlaceId: z.number().int().positive().optional(),
  name: z.string().min(1).max(200),
  description: z.string().max(10_000).optional().nullable(),
  creator: CreatorSchema.optional().nullable(),
  playing: z.number().int().nonnegative().optional().nullable(),
  visits: z.number().int().nonnegative().optional().nullable(),
  favoritedCount: z.number().int().nonnegative().optional().nullable()
}).passthrough();
const GamesResponseSchema = z.object({ data: z.array(GameSchema).max(100) }).passthrough();
const ThumbnailSchema = z.object({ targetId: z.number().int().positive(), state: z.string().optional(), imageUrl: z.string().url().optional().nullable() }).passthrough();
const ThumbnailsResponseSchema = z.object({ data: z.array(ThumbnailSchema).max(100) }).passthrough();

export type RobloxGame = z.infer<typeof GameSchema>;

let activeRequests = 0;
const waiters: Array<() => void> = [];

async function withConcurrency<T>(callback: () => Promise<T>): Promise<T> {
  const limit = getServerEnv().ROBLOX_MAX_CONCURRENCY;
  if (activeRequests >= limit) await new Promise<void>((resolve) => waiters.push(resolve));
  activeRequests += 1;
  try {
    return await callback();
  } finally {
    activeRequests -= 1;
    waiters.shift()?.();
  }
}

async function reserveRateLimit(): Promise<void> {
  const env = getServerEnv();
  const now = Date.now();
  const minute = Math.floor(now / 60_000);
  const key = `rosc:roblox:requests:${minute}`;
  const count = Number(await getRedis().eval(
    "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], 70); end; return count",
    1,
    key
  ));
  if (count > env.ROBLOX_REQUESTS_PER_MINUTE) {
    const retryAfterMs = Math.max(1000, 60_000 - (now % 60_000));
    throw new RobloxProviderError("The configured Roblox public-data request budget is temporarily exhausted.", "LOCAL_RATE_LIMIT", retryAfterMs, 429);
  }
}

async function fetchJson(url: URL, init: RequestInit = {}): Promise<unknown> {
  return withConcurrency(async () => {
    await reserveRateLimit();
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: { accept: "application/json", "user-agent": "RoScout/0.1 (public data research)", ...init.headers },
        signal: AbortSignal.timeout(12_000),
        cache: "no-store"
      });
    } catch (error) {
      const reason = error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network";
      throw new RobloxProviderError(`Roblox public data request failed (${reason}).`, reason.toUpperCase());
    }
    if (response.status === 429) {
      const header = response.headers.get("retry-after");
      const parsed = header ? Number(header) : Number.NaN;
      const retryAfterMs = Number.isFinite(parsed) ? Math.max(1000, parsed * 1000) : 60_000;
      throw new RobloxProviderError("Roblox returned HTTP 429; the worker must wait before retrying.", "HTTP_429", retryAfterMs, 429);
    }
    if (!response.ok) {
      if (response.status >= 500) throw new RobloxProviderError(`Roblox returned HTTP ${response.status}.`, "HTTP_5XX", 0, response.status);
      throw new RobloxProviderError(`Roblox rejected the public-data request with HTTP ${response.status}.`, "HTTP_ERROR", 0, response.status);
    }
    try {
      return await response.json();
    } catch {
      throw new RobloxProviderError("Roblox returned malformed JSON.", "MALFORMED_JSON");
    }
  });
}

const UsernameResponseSchema = z.object({ data: z.array(z.object({ id: z.number().int().positive(), name: z.string().min(1).max(30), displayName: z.string().max(30).optional() })).max(10) }).passthrough();

/** Roblox documents this public lookup as Experimental; callers must capture the claimant's explicit consent and retain that provenance. */
export async function resolveRobloxUsername(usernameValue: string): Promise<{ id: number; name: string; displayName: string | null }> {
  const username = usernameValue.trim().slice(0, 30);
  const url = new URL("https://users.roblox.com/v1/usernames/users");
  const payload = await fetchJson(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usernames: [username], excludeBannedUsers: true }) });
  const parsed = UsernameResponseSchema.safeParse(payload);
  if (!parsed.success) throw new RobloxProviderError("Roblox username lookup returned an unexpected response.", "SCHEMA_MISMATCH");
  const result = parsed.data.data.find((item) => item.name.toLowerCase() === username.toLowerCase());
  if (!result) throw new RobloxProviderError("Roblox username was not found.", "USERNAME_NOT_FOUND", 0, 404);
  return { id: result.id, name: result.name, displayName: result.displayName ?? null };
}

async function cachedJson<T>(key: string, ttlSeconds: number, callback: () => Promise<T>): Promise<T> {
  const redis = getRedis();
  const cached = await redis.get(key);
  if (cached) {
    try { return JSON.parse(cached) as T; } catch { await redis.del(key); }
  }
  const data = await callback();
  await redis.set(key, JSON.stringify(data), "EX", ttlSeconds);
  return data;
}

export async function fetchGameDetails(universeIds: number[]): Promise<RobloxGame[]> {
  const ids = [...new Set(universeIds.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 100);
  if (!ids.length) return [];
  return cachedJson(`rosc:roblox:games:${ids.sort((a, b) => a - b).join(",")}`, 60, async () => {
    const url = new URL("https://games.roblox.com/v1/games");
    url.searchParams.set("universeIds", ids.join(","));
    const parsed = GamesResponseSchema.safeParse(await fetchJson(url));
    if (!parsed.success) throw new RobloxProviderError("Roblox game metadata did not match the expected response format.", "SCHEMA_MISMATCH");
    return parsed.data.data;
  });
}

export async function fetchGameThumbnails(universeIds: number[]): Promise<Map<number, string>> {
  const ids = [...new Set(universeIds.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 100);
  const url = new URL("https://thumbnails.roblox.com/v1/games/icons");
  url.searchParams.set("universeIds", ids.join(","));
  url.searchParams.set("size", "512x512");
  url.searchParams.set("format", "Png");
  url.searchParams.set("isCircular", "false");
  const parsed = ThumbnailsResponseSchema.safeParse(await fetchJson(url));
  if (!parsed.success) throw new RobloxProviderError("Roblox thumbnail response did not match the expected format.", "SCHEMA_MISMATCH");
  return new Map(parsed.data.data.flatMap((item) => item.imageUrl ? [[item.targetId, item.imageUrl] as const] : []));
}

function assertExperimentalDiscoveryEnabled(): void {
  const env = getServerEnv();
  if (env.ROBLOX_WEB_DISCOVERY_ENABLED !== "true" || !env.ROBLOX_DISCOVERY_REVIEWED_AT || !env.ROBLOX_DISCOVERY_POLICY_VERSION) {
    throw new RobloxProviderError("Roblox web discovery is disabled until an operator records a source-policy review.", "DISCOVERY_DISABLED");
  }
  const reviewedAt = new Date(env.ROBLOX_DISCOVERY_REVIEWED_AT);
  if (Number.isNaN(reviewedAt.getTime()) || reviewedAt.getTime() > Date.now() || Date.now() - reviewedAt.getTime() > 180 * 24 * 60 * 60 * 1000) {
    throw new RobloxProviderError("Roblox web-discovery review is missing, future-dated, or older than 180 days.", "DISCOVERY_REVIEW_EXPIRED");
  }
}

function extractUniverseIds(value: unknown): number[] {
  const found = new Set<number>();
  const visit = (node: unknown, depth: number) => {
    if (depth > 12 || node == null) return;
    if (Array.isArray(node)) { for (const item of node.slice(0, 500)) visit(item, depth + 1); return; }
    if (typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    const id = record.universeId ?? record.universe_id ?? record.universeID;
    if ((typeof id === "number" && Number.isSafeInteger(id)) || (typeof id === "string" && /^\d{1,20}$/.test(id))) found.add(Number(id));
    for (const [key, child] of Object.entries(record)) if (key !== "universeId" && key !== "universe_id" && key !== "universeID") visit(child, depth + 1);
  };
  visit(value, 0);
  return [...found].filter((id) => id > 0).slice(0, 50);
}

/** Uses Roblox's undocumented omni-search web surface. It stays disabled until an operator reviews and records its policy. */
export async function searchGamesExperimental(phrase: string): Promise<number[]> {
  assertExperimentalDiscoveryEnabled();
  const cleanPhrase = phrase.trim().slice(0, 100);
  if (!cleanPhrase) return [];
  const url = new URL("https://apis.roblox.com/search-api/omni-search");
  url.searchParams.set("searchQuery", cleanPhrase);
  url.searchParams.set("pageType", "Games");
  url.searchParams.set("sessionId", randomUUID());
  const key = `rosc:roblox:omni:${encodeURIComponent(cleanPhrase.toLowerCase())}`;
  return cachedJson(key, 300, async () => extractUniverseIds(await fetchJson(url)));
}
