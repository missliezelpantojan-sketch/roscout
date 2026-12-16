import { describe, expect, it } from "vitest";
import { calculateScores } from "../../src/lib/scoring";

describe("potential and confidence scoring", () => {
  it("keeps potential and evidence confidence separate and reports unavailable metrics", () => {
    const result = calculateScores({ title: "A game", creatorName: "Creator", currentCcu: 450, totalVisits: null, favorites: null, thumbnailUrl: null, lastObservedAt: new Date(), discoverySource: "roblox-public", observations: [] });
    expect(result.potential).not.toBeNull();
    expect(result.confidence).not.toBeNull();
    expect(result.factors.potential.growth.score).toBeNull();
    expect(result.factors.potential.engagement.score).toBeNull();
    expect(result.factors.confidence.sourceAgreement.score).toBeNull();
  });

  it("calculates a CCU trend from distinct timestamps", () => {
    const result = calculateScores({ title: "A game", currentCcu: 200, lastObservedAt: new Date("2026-12-16T12:00:00Z"), observations: [
      { metric: "CCU", value: 100, source: "source-a", observedAt: new Date("2026-12-16T10:00:00Z") },
      { metric: "CCU", value: 200, source: "source-a", observedAt: new Date("2026-12-16T12:00:00Z") }
    ] }, new Date("2026-12-16T12:00:00Z"));
    expect(result.factors.potential.growth.score).toBeGreaterThan(50);
    expect(result.factors.potential.growth.evidence[0]).toContain("+100.0%");
  });

  it("does not claim corroboration from a single source and scores real overlap", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    const base = { title: "A game", currentCcu: 200, lastObservedAt: now };
    const single = calculateScores({ ...base, observations: [{ metric: "CCU", value: 200, source: "one", observedAt: now }] }, now);
    const overlap = calculateScores({ ...base, observations: [
      { metric: "CCU", value: 200, source: "one", observedAt: now },
      { metric: "CCU", value: 220, source: "two", observedAt: now }
    ] }, now);
    expect(single.factors.confidence.sourceAgreement.score).toBeNull();
    expect(overlap.factors.confidence.sourceAgreement.score).toBeCloseTo(80.95, 1);
  });
});
