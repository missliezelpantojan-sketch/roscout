export class RoTrendsProviderError extends Error {
  constructor(message: string, readonly code: string, readonly retryAfterMs = 0, readonly status?: number) {
    super(message);
    this.name = "RoTrendsProviderError";
  }
}

type NullableNumber = number | null | undefined;
export type RoTrendsGame = {
  game_id: number;
  place_id?: number | null;
  game_name: string;
  icon_url?: string | null;
  creator_name?: string | null;
  primary_genre?: string | null;
  sub_genre?: string | null;
  rank?: NullableNumber;
  rank_change_day?: NullableNumber;
  rank_change_week?: NullableNumber;
  rank_change_month?: NullableNumber;
  playing?: NullableNumber;
  visits?: NullableNumber;
  favorited_count?: NullableNumber;
  earning_rank?: NullableNumber;
  up_votes?: NullableNumber;
  down_votes?: NullableNumber;
  like_ratio?: NullableNumber;
  est_avg_session_duration_naive?: NullableNumber;
};

function numberOrNull(value: unknown): value is number | null | undefined {
  return value == null || (typeof value === "number" && Number.isFinite(value));
}

function parseGame(value: unknown): RoTrendsGame {
  if (!value || typeof value !== "object") throw new RoTrendsProviderError("RoTrends returned an invalid game row.", "SCHEMA_MISMATCH");
  const row = value as Record<string, unknown>;
  if (!Number.isSafeInteger(row.game_id) || Number(row.game_id) <= 0 || typeof row.game_name !== "string" || !row.game_name.trim() || row.game_name.length > 200) {
    throw new RoTrendsProviderError("RoTrends returned a game without a valid ID or title.", "SCHEMA_MISMATCH");
  }
  for (const field of ["place_id", "rank", "rank_change_day", "rank_change_week", "rank_change_month", "playing", "visits", "favorited_count", "earning_rank", "up_votes", "down_votes", "like_ratio", "est_avg_session_duration_naive"]) {
    if (!numberOrNull(row[field])) throw new RoTrendsProviderError(`RoTrends returned an invalid ${field} value.`, "SCHEMA_MISMATCH");
  }
  if (row.icon_url != null && (typeof row.icon_url !== "string" || !row.icon_url.startsWith("https://"))) {
    throw new RoTrendsProviderError("RoTrends returned an invalid icon URL.", "SCHEMA_MISMATCH");
  }
  for (const field of ["creator_name", "primary_genre", "sub_genre"]) {
    if (row[field] != null && typeof row[field] !== "string") throw new RoTrendsProviderError(`RoTrends returned an invalid ${field} value.`, "SCHEMA_MISMATCH");
  }
  return row as RoTrendsGame;
}

export function parseRoTrendsPayload(value: unknown): RoTrendsGame[] {
  if (!value || typeof value !== "object") throw new RoTrendsProviderError("RoTrends returned an invalid response.", "SCHEMA_MISMATCH");
  const payload = value as Record<string, unknown>;
  const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : null;
  if (payload.success !== true || !data || !Array.isArray(data.games) || data.games.length > 100) {
    throw new RoTrendsProviderError("RoTrends returned an unexpected response format.", "SCHEMA_MISMATCH");
  }
  return data.games.map(parseGame);
}
