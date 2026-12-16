import { describe, expect, it } from "vitest";
import { areScoutScreeningChecksClear, canTransitionScoutLead, missingScoutEvidence, REQUIRED_SCOUT_EVIDENCE, REQUIRED_SCOUT_SCREENING_CHECKS } from "../../src/lib/scouting-shared";

describe("LiveOps scouting workflow", () => {
  it("requires the ordered contact and group-chat steps before a submission", () => {
    expect(canTransitionScoutLead("NEW", "RESEARCHING")).toBe(true);
    expect(canTransitionScoutLead("CONTACTED", "INTERESTED")).toBe(true);
    expect(canTransitionScoutLead("INTERESTED", "GROUP_CHAT_CREATED")).toBe(true);
    expect(canTransitionScoutLead("CONTACTED", "SUBMITTED")).toBe(false);
    expect(canTransitionScoutLead("PASS", "RESEARCHING")).toBe(false);
  });

  it("requires every requested dashboard analytics section", () => {
    expect(REQUIRED_SCOUT_EVIDENCE).toHaveLength(14);
    expect(missingScoutEvidence([])).toHaveLength(14);
    expect(missingScoutEvidence(REQUIRED_SCOUT_EVIDENCE.map((item) => item.kind))).toEqual([]);
  });

  it("keeps uncertain game-fit checks out of the clear state", () => {
    const allClear = Object.fromEntries(REQUIRED_SCOUT_SCREENING_CHECKS.map(({ key }) => [key, true]));
    expect(areScoutScreeningChecksClear(allClear)).toBe(true);
    expect(areScoutScreeningChecksClear({ ...allClear, statisticsLookOrganic: false })).toBe(false);
    expect(areScoutScreeningChecksClear(null)).toBe(false);
  });
});
