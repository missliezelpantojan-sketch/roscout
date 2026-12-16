export const WEB_DISCOVERY_SOURCE = "roblox-web-search-experimental";
export const ROTRENDS_DISCOVERY_SOURCE = "rotrends-authorized-feed";
export const ROTRENDS_METRIC_SOURCE = "rotrends-authorized-api";
export const DISCOVERY_POLICY_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

export function isDiscoveryPolicyApproved(input: {
  enabled: string;
  reviewedAt?: string;
  policyVersion?: string;
}, now = Date.now()): boolean {
  if (input.enabled !== "true" || !input.reviewedAt || !input.policyVersion?.trim()) return false;
  const reviewedAt = Date.parse(input.reviewedAt);
  return Number.isFinite(reviewedAt) && reviewedAt <= now && now - reviewedAt <= DISCOVERY_POLICY_MAX_AGE_MS;
}

export function isRoTrendsPolicyApproved(input: {
  enabled: string;
  reviewedAt?: string;
  policyVersion?: string;
}, now = Date.now()): boolean {
  return isDiscoveryPolicyApproved(input, now);
}

export const DEFAULT_DISCOVERY_QUERIES = [
  ["popular action games", "Action"],
  ["popular adventure games", "Adventure"],
  ["popular simulation games", "Simulation"],
  ["popular tycoon games", "Tycoon"],
  ["popular horror games", "Horror"],
  ["popular survival games", "Survival"],
  ["popular racing games", "Racing"],
  ["popular obstacle course games", "Obby"],
  ["popular strategy games", "Strategy"],
  ["popular puzzle games", "Puzzle"],
  ["popular sports games", "Sports"],
  ["popular tower defense games", "Tower Defense"],
  ["popular fighting games", "Fighting"],
  ["popular incremental games", "Incremental"],
  ["popular collecting games", "Collecting"],
  ["popular open world games", "Open World"],
  ["new trending Roblox games", "Trending"]
] as const;

export const DEFAULT_ROTRENDS_DISCOVERY_QUERIES = [
  ["RoTrends daily rank movers", "Trending"]
] as const;
