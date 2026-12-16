import "server-only";
import { getServerEnv } from "@/lib/env";
import { getRedis } from "@/lib/redis";
import { parseRoTrendsPayload, RoTrendsProviderError, type RoTrendsGame } from "./rotrends-shared";

export { parseRoTrendsPayload, RoTrendsProviderError } from "./rotrends-shared";
export type { RoTrendsGame } from "./rotrends-shared";

export const ROTRENDS_API_SOURCE_URL = "https://api.rotrends.com/explore/games/all";

function buildTrendingUrl(pageSize: number): URL {
  const url = new URL(ROTRENDS_API_SOURCE_URL);
  url.searchParams.set("page", "1");
  url.searchParams.set("page_size", String(pageSize));
  url.searchParams.set("rows", String(pageSize));
  url.searchParams.set("sort", "-rank_change_day");
  url.searchParams.set("fields", [
    "creator_name", "game_name", "icon_url", "place_id", "primary_genre", "sub_genre",
    "rank", "rank_change_day", "rank_change_week", "rank_change_month", "playing", "visits",
    "favorited_count", "earning_rank", "up_votes", "down_votes", "like_ratio", "est_avg_session_duration_naive"
  ].join(","));
  return url;
}

async function reserveRateLimit(): Promise<void> {
  const env = getServerEnv();
  const minute = Math.floor(Date.now() / 60_000);
  const count = Number(await getRedis().eval(
    "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], 70); end; return count",
    1,
    `rosc:rotrends:requests:${minute}`
  ));
  if (count > env.ROTRENDS_REQUESTS_PER_MINUTE) {
    const retryAfterMs = Math.max(1000, 60_000 - (Date.now() % 60_000));
    throw new RoTrendsProviderError("The configured RoTrends request budget is temporarily exhausted.", "LOCAL_RATE_LIMIT", retryAfterMs, 429);
  }
}

function retryAfterMilliseconds(response: Response): number {
  const header = response.headers.get("retry-after");
  if (!header) return 60_000;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(1000, seconds * 1000);
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(1000, date - Date.now()) : 60_000;
}

export async function fetchRoTrendsTrending(pageSize = 50): Promise<{ games: RoTrendsGame[]; sourceUrl: string }> {
  const size = Math.max(10, Math.min(100, Math.floor(pageSize)));
  const url = buildTrendingUrl(size);
  const cacheKey = `rosc:rotrends:trending:${size}`;
  const redis = getRedis();
  const cached = await redis.get(cacheKey);
  if (cached) {
    try { return { games: parseRoTrendsPayload(JSON.parse(cached)), sourceUrl: url.toString() }; }
    catch { await redis.del(cacheKey); }
  }

  await reserveRateLimit();
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "RoScout/0.1 (authorized RoTrends integration)", referer: "https://www.rotrends.com/games" },
      signal: AbortSignal.timeout(12_000),
      cache: "no-store"
    });
  } catch (error) {
    const reason = error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network";
    throw new RoTrendsProviderError(`RoTrends request failed (${reason}).`, reason.toUpperCase());
  }
  if (response.status === 429) throw new RoTrendsProviderError("RoTrends rate limited the request; the worker must wait before retrying.", "HTTP_429", retryAfterMilliseconds(response), 429);
  if (!response.ok) {
    const code = response.status >= 500 ? "HTTP_5XX" : "HTTP_ERROR";
    throw new RoTrendsProviderError(`RoTrends returned HTTP ${response.status}.`, code, 0, response.status);
  }
  const body = await response.text();
  if (body.length > 2_000_000) throw new RoTrendsProviderError("RoTrends response exceeded the configured size limit.", "RESPONSE_TOO_LARGE");
  let payload: unknown;
  try { payload = JSON.parse(body); } catch { throw new RoTrendsProviderError("RoTrends returned malformed JSON.", "MALFORMED_JSON"); }
  const games = parseRoTrendsPayload(payload);
  await redis.set(cacheKey, JSON.stringify(payload), "EX", 300);
  return { games, sourceUrl: url.toString() };
}
