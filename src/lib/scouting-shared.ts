export const SCOUT_LEAD_STATUSES = ["NEW", "RESEARCHING", "CONTACTED", "INTERESTED", "GROUP_CHAT_REQUESTED", "GROUP_CHAT_CREATED", "SUBMITTED", "UNDER_REVIEW", "LIVEOPS_ACTIVE", "PASS"] as const;
export type ScoutLeadStatus = (typeof SCOUT_LEAD_STATUSES)[number];

export const REQUIRED_SCOUT_EVIDENCE = [
  { kind: "OVERVIEW_BENCHMARK_DAILY", label: "Overview → Benchmarks · daily", help: "Full page, including every available daily snapshot and performance comparisons." },
  { kind: "OVERVIEW_BENCHMARK_7_DAY", label: "Overview → Benchmarks · 7-day average", help: "Full page with the 7-day average and comparison period visible." },
  { kind: "ACQUISITIONS_OVERALL", label: "Acquisitions → Overall", help: "Full page with available recommendation and discovery data." },
  { kind: "ACQUISITIONS_HOME_RECOMMENDATIONS", label: "Acquisitions → Home Recommendations", help: "Full page with available recommendation and discovery data." },
  { kind: "ENGAGEMENT_HOURLY", label: "Engagement → Hourly Engagement", help: "Show the time range and hourly activity." },
  { kind: "ENGAGEMENT_AVERAGE_SESSION", label: "Engagement → Average Session Time", help: "Show the time range and average session metric." },
  { kind: "RETENTION_FULL", label: "Retention · full page", help: "Full page with all available retention graphs." },
  { kind: "RETENTION_D1", label: "Retention · D1", help: "Day-one retention." },
  { kind: "RETENTION_D7", label: "Retention · D7", help: "Day-seven retention." },
  { kind: "RETENTION_D30", label: "Retention · D30", help: "Day-thirty retention." },
  { kind: "REVENUE_HOURLY", label: "Revenue → Hourly Revenue", help: "Show figures, time range, and any visible trends." },
  { kind: "REVENUE_ARPDAU", label: "Revenue → ARPDAU", help: "Show the ARPDAU value and selected period." },
  { kind: "CREATOR_REWARDS", label: "Creator Rewards", help: "Show the Creator Rewards page and available figures." },
  { kind: "DEMOGRAPHICS", label: "Demographics", help: "Full page with audience breakdowns and available statistics." }
] as const;

export const REQUIRED_SCOUT_SCREENING_CHECKS = [
  { key: "originalWorkReviewed", label: "Reviewed for direct copies and obvious clones" },
  { key: "notModded", label: "No modded experience flags found" },
  { key: "noKnownDmcA", label: "No known DMCA or infringing-content flags found" },
  { key: "productionQualityReviewed", label: "Reviewed for low-effort or generic production" },
  { key: "statisticsLookOrganic", label: "Public statistics reviewed for signs of artificial activity" }
] as const;

export type ScoutScreeningChecks = Record<(typeof REQUIRED_SCOUT_SCREENING_CHECKS)[number]["key"], boolean>;

const transitions: Record<ScoutLeadStatus, readonly ScoutLeadStatus[]> = {
  NEW: ["RESEARCHING", "PASS"],
  RESEARCHING: ["CONTACTED", "PASS"],
  CONTACTED: ["INTERESTED", "PASS"],
  INTERESTED: ["GROUP_CHAT_REQUESTED", "GROUP_CHAT_CREATED", "PASS"],
  GROUP_CHAT_REQUESTED: ["GROUP_CHAT_CREATED", "PASS"],
  GROUP_CHAT_CREATED: ["SUBMITTED", "PASS"],
  SUBMITTED: ["UNDER_REVIEW", "GROUP_CHAT_CREATED", "PASS"],
  UNDER_REVIEW: ["LIVEOPS_ACTIVE", "GROUP_CHAT_CREATED", "PASS"],
  LIVEOPS_ACTIVE: ["GROUP_CHAT_CREATED", "PASS"],
  PASS: []
};

export function canTransitionScoutLead(current: ScoutLeadStatus, next: ScoutLeadStatus): boolean {
  return current === next || transitions[current].includes(next);
}

export function areScoutScreeningChecksClear(value: Partial<ScoutScreeningChecks> | null | undefined): value is ScoutScreeningChecks {
  return Boolean(value && REQUIRED_SCOUT_SCREENING_CHECKS.every(({ key }) => value[key] === true));
}

export function missingScoutEvidence(kinds: readonly string[]): string[] {
  const available = new Set(kinds);
  return REQUIRED_SCOUT_EVIDENCE.filter(({ kind }) => !available.has(kind)).map(({ label }) => label);
}
