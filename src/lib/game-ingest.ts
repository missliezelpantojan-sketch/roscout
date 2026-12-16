import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { GameMetric } from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/prisma";
import { classifyGame } from "@/lib/exclusions";
import { calculateScores, type MetricObservation } from "@/lib/scoring";
import type { RobloxGame } from "@/lib/roblox-public";

const SOURCE = "roblox-games-api-experimental";
const SOURCE_URL = "https://games.roblox.com/v1/games";
const POLICY_VERSION = "exclusions-v1";

export async function ingestRobloxGame(input: {
  game: RobloxGame;
  thumbnailUrl?: string;
  discoverySource: string;
  queryPhrase: string;
  discoveryQueryId?: string;
  category: string;
  scanRunId?: string;
  metricSource?: string;
  metricSourceUrl?: string;
  additionalMetrics?: Array<{ metric: GameMetric; value: number | null | undefined }>;
}) {
  const db = getPrisma();
  const now = new Date();
  const placeId = input.game.rootPlaceId;
  const gameUrl = `https://www.roblox.com/games/${placeId ?? input.game.id}`;
  const stats: Array<[GameMetric, number | null | undefined]> = [
    ["CCU", input.game.playing],
    ["VISITS", input.game.visits],
    ["FAVORITES", input.game.favoritedCount],
    ...(input.additionalMetrics ?? []).map((item) => [item.metric, item.value] as [GameMetric, number | null | undefined])
  ];
  const metricSource = input.metricSource ?? SOURCE;
  const metricSourceUrl = input.metricSourceUrl ?? SOURCE_URL;
  const result = await db.$transaction(async (tx) => {
    const game = await tx.game.upsert({
      where: { universeId: BigInt(input.game.id) },
      create: {
        universeId: BigInt(input.game.id),
        placeId: placeId == null ? null : BigInt(placeId),
        title: input.game.name,
        description: input.game.description ?? null,
        creatorId: input.game.creator?.id == null ? null : BigInt(input.game.creator.id),
        creatorName: input.game.creator?.name ?? null,
        creatorType: input.game.creator?.type ?? null,
        thumbnailUrl: input.thumbnailUrl ?? null,
        thumbnailStatus: input.thumbnailUrl ? "AVAILABLE" : "UNAVAILABLE",
        gameUrl,
        currentCcu: input.game.playing == null ? null : BigInt(input.game.playing),
        totalVisits: input.game.visits == null ? null : BigInt(input.game.visits),
        favorites: input.game.favoritedCount == null ? null : BigInt(input.game.favoritedCount),
        category: input.category,
        discoverySource: input.discoverySource,
        discoveredAt: now,
        lastObservedAt: now,
        lastVerifiedAt: now
      },
      update: {
        placeId: placeId == null ? undefined : BigInt(placeId),
        title: input.game.name,
        description: input.game.description ?? undefined,
        creatorId: input.game.creator?.id == null ? undefined : BigInt(input.game.creator.id),
        creatorName: input.game.creator?.name ?? undefined,
        creatorType: input.game.creator?.type ?? undefined,
        thumbnailUrl: input.thumbnailUrl,
        thumbnailStatus: input.thumbnailUrl ? "AVAILABLE" : undefined,
        gameUrl,
        currentCcu: input.game.playing == null ? undefined : BigInt(input.game.playing),
        totalVisits: input.game.visits == null ? undefined : BigInt(input.game.visits),
        favorites: input.game.favoritedCount == null ? undefined : BigInt(input.game.favoritedCount),
        category: input.category,
        discoverySource: input.discoverySource,
        lastObservedAt: now,
        lastVerifiedAt: now
      }
    });

    if (input.discoveryQueryId) {
      await tx.gameDiscovery.upsert({
        where: { gameId_queryId: { gameId: game.id, queryId: input.discoveryQueryId } },
        create: { gameId: game.id, queryId: input.discoveryQueryId, source: input.discoverySource },
        update: { discoveredAt: now, source: input.discoverySource }
      });
    }

    const observationData = stats.flatMap(([metric, value]) => value == null ? [] : [{
      gameId: game.id,
      metric,
      value: new Prisma.Decimal(value),
      source: metricSource,
      sourceUrl: metricSourceUrl,
      sourceUpdatedAt: null,
      observedAt: now,
      freshnessSeconds: null,
      scanRunId: input.scanRunId
    }]);
    if (observationData.length) await tx.gameObservation.createMany({ data: observationData });
    const observationsRaw = await tx.gameObservation.findMany({ where: { gameId: game.id }, orderBy: { observedAt: "desc" }, take: 100 });
    const observations: MetricObservation[] = observationsRaw.map((item) => ({
      metric: item.metric,
      value: Number(item.value ?? 0),
      source: item.source,
      observedAt: item.observedAt
    })).reverse();
    const scoring = calculateScores({
      title: game.title,
      creatorName: game.creatorName,
      thumbnailUrl: game.thumbnailUrl,
      currentCcu: game.currentCcu == null ? null : Number(game.currentCcu),
      totalVisits: game.totalVisits == null ? null : Number(game.totalVisits),
      favorites: game.favorites == null ? null : Number(game.favorites),
      lastObservedAt: now,
      discoverySource: input.discoverySource,
      observations
    }, now);
    const classification = classifyGame({ title: game.title, description: game.description, category: input.category, currentCcu: game.currentCcu == null ? null : Number(game.currentCcu) });
    const updated = await tx.game.update({
      where: { id: game.id },
      data: { eligibility: classification.decision, exclusionReason: classification.decision === "QUALIFIED" ? null : classification.reason }
    });
    await tx.opportunityScore.create({
      data: {
        gameId: game.id,
        version: scoring.version,
        potential: scoring.potential,
        confidence: scoring.confidence,
        factors: scoring.factors as Prisma.InputJsonValue,
        reasons: scoring.reasons as unknown as Prisma.InputJsonValue,
        evidenceIds: observationsRaw.map((item) => item.id) as Prisma.InputJsonValue
      }
    });
    if (classification.decision !== "QUALIFIED") {
      await tx.gameExclusion.create({
        data: {
          gameId: game.id,
          decision: classification.decision,
          reason: classification.reason,
          policyVersion: POLICY_VERSION,
          evidence: { title: game.title, category: input.category, source: input.discoverySource } as Prisma.InputJsonValue
        }
      });
    }
    return { game: updated, score: scoring, classification, observationCount: observationData.length };
  });

  return result;
}
