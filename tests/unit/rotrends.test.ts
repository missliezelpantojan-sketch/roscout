import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isRoTrendsPolicyApproved } from "../../src/lib/discovery-config";
import { parseRoTrendsPayload, RoTrendsProviderError } from "../../src/lib/rotrends-shared";

const game = {
  game_id: 123456,
  place_id: 789012,
  game_name: "A real game",
  icon_url: "https://tr.rbxcdn.com/icon.png",
  creator_name: "Creator",
  primary_genre: "Simulation",
  rank: 12,
  rank_change_day: 3,
  rank_change_week: -8,
  rank_change_month: 20,
  playing: 123,
  visits: 456789,
  favorited_count: 987,
  earning_rank: 55,
  up_votes: 900,
  down_votes: 20,
  like_ratio: 0.978,
  est_avg_session_duration_naive: 542
};

describe("RoTrends source", () => {
  it("parses the provider's game-table response while preserving rank and metric fields", () => {
    const parsed = parseRoTrendsPayload({ success: true, data: { games: [game], total_count: 1 } });
    expect(parsed).toEqual([game]);
  });

  it("rejects provider errors and malformed game values", () => {
    expect(() => parseRoTrendsPayload({ success: false, data: { games: [] } })).toThrow(RoTrendsProviderError);
    expect(() => parseRoTrendsPayload({ success: true, data: { games: [{ ...game, rank_change_day: "many" }] } })).toThrow(RoTrendsProviderError);
  });

  it("requires an enabled, current permission review", () => {
    const today = Date.parse("2026-12-16T12:00:00Z");
    expect(isRoTrendsPolicyApproved({ enabled: "true", reviewedAt: "2026-12-16", policyVersion: "consent-v1" }, today)).toBe(true);
    expect(isRoTrendsPolicyApproved({ enabled: "false", reviewedAt: "2026-12-16", policyVersion: "consent-v1" }, today)).toBe(false);
    expect(isRoTrendsPolicyApproved({ enabled: "true", reviewedAt: "2025-12-16", policyVersion: "consent-v1" }, today)).toBe(false);
  });
});
