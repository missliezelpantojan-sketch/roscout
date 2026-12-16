export const SCORING_VERSION = "potential-confidence-v1";

export type MetricObservation = {
  metric: "CCU" | "VISITS" | "FAVORITES" | "RANK" | "RANK_CHANGE_DAY" | "RANK_CHANGE_WEEK" | "RANK_CHANGE_MONTH" | "AVG_SESSION_DURATION_ESTIMATE" | "EARNING_RANK" | "LIKE_RATIO" | "UP_VOTES" | "DOWN_VOTES";
  value: number;
  source: string;
  observedAt: Date;
};

export type ScoreInput = {
  title: string;
  creatorName?: string | null;
  thumbnailUrl?: string | null;
  currentCcu?: number | null;
  totalVisits?: number | null;
  favorites?: number | null;
  lastObservedAt?: Date | null;
  discoverySource?: string | null;
  aiPresentationScore?: number | null;
  aiPresentationSource?: string | null;
  observations: MetricObservation[];
};

type Factor = { score: number | null; weight: number; explanation: string; evidence: string[] };

const potentialWeights = {
  growth: 0.25,
  engagement: 0.2,
  activity: 0.2,
  presentation: 0.15,
  market: 0.1,
  acquisition: 0.1
} as const;

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function ccuTrend(observations: MetricObservation[]): { score: number; evidence: string[] } | null {
  const points = observations
    .filter((item) => item.metric === "CCU")
    .sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime());
  if (points.length < 2) return null;
  const recent = points.at(-1)!;
  const previous = [...points].reverse().find((item) => item.observedAt.getTime() < recent.observedAt.getTime());
  if (!previous || previous.value <= 0) return null;
  const deltaPct = ((recent.value - previous.value) / previous.value) * 100;
  const score = clamp(50 + (Math.sign(deltaPct) * Math.log1p(Math.abs(deltaPct)) * 11));
  return {
    score,
    evidence: [`CCU changed ${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}% between observations ${previous.observedAt.toISOString()} and ${recent.observedAt.toISOString()}.`]
  };
}

function potentialFactors(input: ScoreInput): Record<string, Factor> {
  const trend = ccuTrend(input.observations);
  const visits = input.totalVisits;
  const favorites = input.favorites;
  const ratio = visits && visits > 0 && favorites != null ? favorites / visits : null;
  const titleLength = input.title.trim().length;
  const titleScore = titleLength > 0 ? clamp(100 - Math.max(0, titleLength - 26) * 2.3 - (titleLength < 4 ? 25 : 0)) : null;
  const heuristicPresentationScore = titleScore == null && !input.thumbnailUrl
    ? null
    : clamp((titleScore ?? 50) * 0.55 + (input.thumbnailUrl ? 45 : 0));
  const presentationScore = input.aiPresentationScore == null ? heuristicPresentationScore : clamp(input.aiPresentationScore);

  return {
    growth: {
      score: trend?.score ?? null,
      weight: potentialWeights.growth,
      explanation: trend ? "Based on the observed change in concurrent players." : "Needs at least two time-separated CCU observations.",
      evidence: trend?.evidence ?? []
    },
    engagement: {
      score: ratio == null ? null : clamp((ratio / 0.08) * 100),
      weight: potentialWeights.engagement,
      explanation: ratio == null ? "Favorites-to-visits ratio is unavailable." : `Favorites are ${(ratio * 100).toFixed(2)}% of recorded visits; the comparison scale tops out at 8%.`,
      evidence: ratio == null ? [] : [`${favorites!.toLocaleString()} favorites / ${visits!.toLocaleString()} visits.`]
    },
    activity: {
      score: input.currentCcu == null ? null : clamp((Math.log10(input.currentCcu + 1) / Math.log10(100_001)) * 100),
      weight: potentialWeights.activity,
      explanation: input.currentCcu == null ? "Current CCU is unavailable." : "Log-scaled concurrent player count; 100,000 CCU reaches the scale ceiling.",
      evidence: input.currentCcu == null ? [] : [`${input.currentCcu.toLocaleString()} concurrent players were reported.`]
    },
    presentation: {
      score: presentationScore,
      weight: potentialWeights.presentation,
      explanation: input.aiPresentationScore == null ? "Heuristic title length/readability and thumbnail availability only; no AI or visual quality claim was made." : `AI title and original-thumbnail review from ${input.aiPresentationSource ?? "configured model"}; this remains an estimate.`,
      evidence: [
        ...(titleLength ? [`Original title length: ${titleLength} characters.`] : []),
        ...(input.thumbnailUrl ? ["A Roblox thumbnail URL was returned by the source."] : [])
      ]
    },
    market: {
      score: null,
      weight: potentialWeights.market,
      explanation: "Market opportunity is not scored until comparable category and market evidence is available.",
      evidence: []
    },
    acquisition: {
      score: null,
      weight: potentialWeights.acquisition,
      explanation: "Acquisition intent or ownership status is not inferred from public game statistics.",
      evidence: []
    }
  };
}

function weightedAvailableScore(factors: Record<string, Factor>): number | null {
  const available = Object.values(factors).filter((factor) => factor.score != null);
  const totalWeight = available.reduce((sum, factor) => sum + factor.weight, 0);
  if (totalWeight === 0) return null;
  return Math.round(available.reduce((sum, factor) => sum + factor.score! * factor.weight, 0) / totalWeight);
}

export function calculateScores(input: ScoreInput, now = new Date()) {
  const potentialFactorsMap = potentialFactors(input);
  const experimentalSource = input.discoverySource?.includes("experimental") || input.observations.some((item) => item.source.includes("experimental"));
  const sourceReliability = experimentalSource ? 0.55 : input.discoverySource?.startsWith("roblox-") ? 0.9 : 0.65;
  const populatedFields = [input.title, input.creatorName, input.thumbnailUrl, input.currentCcu, input.totalVisits, input.favorites].filter((value) => value != null && value !== "").length;
  const completeness = (populatedFields / 6) * 100;
  const ageHours = input.lastObservedAt ? Math.max(0, (now.getTime() - input.lastObservedAt.getTime()) / 3_600_000) : Number.POSITIVE_INFINITY;
  const freshness = Number.isFinite(ageHours) ? clamp(100 - ageHours * 3) : 0;
  const ccuCount = input.observations.filter((item) => item.metric === "CCU").length;
  const history = clamp((Math.log2(ccuCount + 1) / Math.log2(9)) * 100);
  const metricSources = new Map<string, Map<string, number[]>>();
  for (const item of input.observations) {
    const key = `${item.metric}:${Math.floor(item.observedAt.getTime() / 3_600_000)}`;
    const sources = metricSources.get(key) ?? new Map<string, number[]>();
    const values = sources.get(item.source) ?? [];
    values.push(item.value);
    sources.set(item.source, values);
    metricSources.set(key, sources);
  }
  const overlapScores: number[] = [];
  for (const sources of metricSources.values()) {
    if (sources.size < 2) continue;
    const sourceValues = [...sources.values()].map((values) => values.reduce((sum, value) => sum + value, 0) / values.length);
    const average = sourceValues.reduce((sum, value) => sum + value, 0) / sourceValues.length;
    if (average <= 0) { overlapScores.push(sourceValues.every((value) => value === 0) ? 100 : 0); continue; }
    const spreadPct = (Math.max(...sourceValues) - Math.min(...sourceValues)) / average * 100;
    overlapScores.push(clamp(100 - spreadPct * 2));
  }
  const agreement = overlapScores.length ? overlapScores.reduce((sum, score) => sum + score, 0) / overlapScores.length : null;
  const confidenceFactors = {
    completeness: { score: completeness, weight: 0.3, explanation: `${populatedFields} of 6 requested fields are present.` },
    sourceReliability: { score: sourceReliability * 100, weight: 0.25, explanation: `${input.discoverySource ?? "Unknown source"} source reliability baseline.` },
    freshness: { score: freshness, weight: 0.2, explanation: Number.isFinite(ageHours) ? `Latest observation is ${ageHours.toFixed(1)} hours old.` : "Observation time is unknown." },
    history: { score: history, weight: 0.15, explanation: `${ccuCount} CCU observations are stored.` },
    sourceAgreement: { score: agreement, weight: 0.1, explanation: agreement == null ? "No overlapping observations from independent sources are available." : `Average agreement across ${overlapScores.length} overlapping metric and time-window comparisons.` }
  };
  const availableConfidence = Object.values(confidenceFactors).filter((factor) => factor.score != null);
  const confidenceWeight = availableConfidence.reduce((sum, factor) => sum + factor.weight, 0);
  const confidence = confidenceWeight === 0 ? null : Math.round(availableConfidence.reduce((sum, factor) => sum + factor.score! * factor.weight, 0) / confidenceWeight);

  return {
    version: SCORING_VERSION,
    potential: weightedAvailableScore(potentialFactorsMap),
    confidence,
    factors: { potential: potentialFactorsMap, confidence: confidenceFactors },
    reasons: Object.entries(potentialFactorsMap).map(([name, factor]) => ({ name, ...factor }))
  };
}
