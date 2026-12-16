"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Observation = { id: string; metric: "CCU" | "VISITS" | "FAVORITES"; value: string | null; source: string; sourceUrl: string | null; sourceUpdatedAt: string | null; observedAt: string; freshnessSeconds: number | null };
type Factor = { score: number | null; weight: number; explanation: string; evidence: string[] };
type Game = {
  id: string; title: string; description: string | null; universeId: string; placeId: string | null; creatorId: string | null; creatorName: string | null; creatorType: string | null; thumbnailUrl: string | null; gameUrl: string; currentCcu: string | null; totalVisits: string | null; favorites: string | null; category: string | null; eligibility: string; exclusionReason: string | null; discoverySource: string | null; discoveredAt: string | null; lastObservedAt: string | null; lastVerifiedAt: string | null;
  observations: Observation[]; scoreRecords: Array<{ potential: number | null; confidence: number | null; version: string; factors: { potential?: Record<string, Factor>; confidence?: Record<string, Factor> }; reasons: unknown; scoredAt: string }>; exclusions: Array<{ decision: string; reason: string; policyVersion: string; createdAt: string }>; reviews: Array<{ status: string; titleAnalysis: unknown; imageAnalysis: unknown; reason: string | null; reviewedAt: string }>;
};

function count(value: string | null) { if (value == null) return "Unavailable"; const parsed = Number(value); return Number.isFinite(parsed) ? Intl.NumberFormat("en", { notation: parsed > 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(parsed) : "Unavailable"; }
function age(when: string | null) { if (!when) return "Unknown"; const hours = Math.max(0, (Date.now() - new Date(when).getTime()) / 3_600_000); return hours < 1 ? `${Math.max(1, Math.floor(hours * 60))}m ago` : hours < 48 ? `${hours.toFixed(1)}h ago` : `${(hours / 24).toFixed(1)}d ago`; }

export function GameResearch({ gameId }: { gameId: string }) {
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  useEffect(() => { void fetch(`/api/v1/games/${gameId}`, { cache: "no-store" }).then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error ?? "Game not found."); setGame(body); }).catch((cause) => setError(cause instanceof Error ? cause.message : "Game not found.")); }, [gameId]);
  const ccuHistory = useMemo(() => (game?.observations ?? []).filter((item) => item.metric === "CCU").slice().reverse(), [game]);
  if (error) return <section className="panel empty-state"><h2>Research data unavailable</h2><p>{error}</p><Link className="button" href="/discover">Back to discover</Link></section>;
  if (!game) return <section className="panel empty-state"><p>Loading source observations…</p></section>;
  const score = game.scoreRecords[0];
  const factors = score?.factors;
  const maxCcu = Math.max(1, ...ccuHistory.map((item) => Number(item.value ?? 0)));
  const creatorUrl = game.creatorId ? game.creatorType === "Group" ? `https://www.roblox.com/groups/${game.creatorId}` : `https://www.roblox.com/users/${game.creatorId}/profile` : null;

  async function requestReview() {
    setReviewBusy(true); setReviewMessage("");
    try {
      const response = await fetch(`/api/v1/games/${gameId}/review`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "AI review failed.");
      setReviewMessage(`AI review saved with disposition ${body.disposition}.`);
      const refreshed = await fetch(`/api/v1/games/${gameId}`, { cache: "no-store" });
      if (refreshed.ok) setGame(await refreshed.json());
    } catch (cause) { setReviewMessage(cause instanceof Error ? cause.message : "AI review failed."); }
    finally { setReviewBusy(false); }
  }

  return <>
    <header className="page-head"><div><div className="eyebrow">Game research · Universe {game.universeId}</div><h1 style={{ marginTop: 7 }}>{game.title}</h1><p>{game.creatorName ? <>Creator: {creatorUrl ? <a style={{ color: "#a9b8ff" }} href={creatorUrl} target="_blank" rel="noopener noreferrer">{game.creatorName} ↗</a> : game.creatorName}</> : "Creator information unavailable."} · <span className={`status-pill${game.eligibility === "QUALIFIED" ? " status-running" : " status-degraded"}`}>{game.eligibility.replaceAll("_", " ")}</span></p></div><div className="page-actions"><a className="button" href={game.gameUrl} target="_blank" rel="noopener noreferrer">Open on Roblox ↗</a><Link className="button" href="/discover">Back to Discover</Link></div></header>
    {game.eligibility !== "QUALIFIED" && <div className="notice" style={{ marginBottom: 14 }}>This game is hidden from the qualified opportunity feed. Decision: {game.exclusionReason ?? game.eligibility}.</div>}
    <section className="grid-2">
      <article className="panel" style={{ overflow: "hidden" }}>{game.thumbnailUrl ? <div style={{ position: "relative", aspectRatio: "16/9" }}><Image src={game.thumbnailUrl} alt={`Original Roblox thumbnail for ${game.title}`} fill sizes="(max-width:760px) 100vw, 50vw" unoptimized /></div> : <div className="game-image-empty" style={{ minHeight: 240 }}>Roblox thumbnail unavailable</div>}<div className="panel-pad"><div className="eyebrow">Original Roblox listing</div><p style={{ lineHeight: 1.65, color: "#bcc3cf", whiteSpace: "pre-wrap" }}>{game.description || "Roblox description unavailable."}</p></div></article>
      <article className="panel panel-pad"><div className="eyebrow">CURRENT PUBLIC METRICS</div><div className="data-row"><span>Concurrent players</span><strong>{count(game.currentCcu)}</strong></div><div className="data-row"><span>Total visits</span><strong>{count(game.totalVisits)}</strong></div><div className="data-row"><span>Favorites</span><strong>{count(game.favorites)}</strong></div><div className="data-row"><span>Category</span><strong>{game.category ?? "Unclassified"}</strong></div><div className="data-row"><span>Universe ID</span><strong>{game.universeId}</strong></div><div className="data-row"><span>Place ID</span><strong>{game.placeId ?? "Unavailable"}</strong></div><div className="data-row"><span>Data freshness</span><strong>{age(game.lastObservedAt)} · {game.lastObservedAt ? new Date(game.lastObservedAt).toLocaleString() : "unknown"}</strong></div><div className="data-row"><span>Discovery source</span><strong>{game.discoverySource ?? "Unknown"}</strong></div><div className="data-row"><span>Discovery timestamp</span><strong>{game.discoveredAt ? new Date(game.discoveredAt).toLocaleString() : "Unknown"}</strong></div><div className="data-row"><span>Last source verification</span><strong>{game.lastVerifiedAt ? new Date(game.lastVerifiedAt).toLocaleString() : "Not verified"}</strong></div></article>
    </section>
    <section className="grid-2" style={{ marginTop: 14 }}>
      <article className="panel panel-pad"><div className="eyebrow">OPPORTUNITY POTENTIAL</div><h2 style={{ margin: "8px 0 14px", fontSize: 30 }}>{score?.potential == null ? "Not scored" : `${score.potential} / 100`}</h2><div className="score-grid">{Object.entries(factors?.potential ?? {}).map(([key, factor]) => <div className="score-factor" key={key}><div className="score-factor-top"><span>{key}</span><strong>{factor.score == null ? "—" : `${factor.score}/100`}</strong></div><p>{factor.explanation}</p>{factor.evidence.map((item, index) => <p key={index} style={{ color: "#b9c6ff" }}>{item}</p>)}</div>)}</div><p className="muted" style={{ fontSize: 11 }}>Scoring version: {score?.version ?? "none"}. Missing or unsupported factors are omitted from weighted potential.</p></article>
      <article className="panel panel-pad"><div className="eyebrow">DATA CONFIDENCE</div><h2 style={{ margin: "8px 0 14px", fontSize: 30 }}>{score?.confidence == null ? "Not calculated" : `${score.confidence}%`}</h2><div className="score-grid">{Object.entries(factors?.confidence ?? {}).map(([key, factor]) => <div className="score-factor" key={key}><div className="score-factor-top"><span>{key.replace(/([A-Z])/g, " $1")}</span><strong>{factor.score == null ? "—" : `${factor.score}/100`}</strong></div><p>{factor.explanation}</p></div>)}</div><p className="muted" style={{ fontSize: 11 }}>Confidence is separate from potential. It does not represent prediction accuracy until independently calibrated.</p></article>
    </section>
    <section className="panel panel-pad" style={{ marginTop: 14 }}><div className="eyebrow">HISTORICAL PLAYER ACTIVITY</div><h2 style={{ fontSize: 17, margin: "8px 0 12px" }}>Concurrent player observations</h2>{ccuHistory.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Observed at</th><th>CCU</th><th>Change from previous</th><th>Source</th></tr></thead><tbody>{ccuHistory.map((item, index) => { const previous = index > 0 ? Number(ccuHistory[index - 1].value ?? 0) : null; const current = Number(item.value ?? 0); const change = previous && previous > 0 ? ((current - previous) / previous) * 100 : null; return <tr key={item.id}><td>{new Date(item.observedAt).toLocaleString()}</td><td><strong>{count(item.value)}</strong><div style={{ marginTop: 6, width: 180, maxWidth: "100%", height: 5, borderRadius: 99, background: "#292f3a" }}><div style={{ height: 5, width: `${Math.max(1, (current / maxCcu) * 100)}%`, borderRadius: 99, background: "#8299ff" }} /></div></td><td>{change == null ? "Baseline" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}</td><td>{item.sourceUrl ? <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#a9b8ff" }}>{item.source} ↗</a> : item.source}</td></tr>; })}</tbody></table></div> : <p className="muted">No historical player observations are stored yet. Historical trends are not estimated from a single reading.</p>}</section>
    <section className="grid-2" style={{ marginTop: 14 }}>
      <article className="panel panel-pad"><div className="eyebrow">AI TITLE AND THUMBNAIL REVIEW</div>{game.reviews.length ? game.reviews.map((review) => <div key={review.reviewedAt}><div className="data-row"><span>Status</span><strong>{review.status}</strong></div><div className="data-row"><span>Reviewed at</span><strong>{new Date(review.reviewedAt).toLocaleString()}</strong></div><pre style={{ overflow: "auto", whiteSpace: "pre-wrap", color: "#c0c7d4", fontSize: 11 }}>{JSON.stringify({ title: review.titleAnalysis, thumbnail: review.imageAnalysis }, null, 2)}</pre><p className="muted">{review.reason}</p></div>) : <p className="muted">AI review has not run. Title and thumbnail quality are not claimed. Original image URL: {game.thumbnailUrl ?? "unavailable"}</p>}<div className="page-actions"><button className="button button-small" onClick={() => void requestReview()} disabled={reviewBusy || !game.thumbnailUrl}>{reviewBusy ? "Reviewing…" : "Run AI review"}</button><span className="muted" role="status">{reviewMessage}</span></div><p className="muted" style={{ fontSize: 11 }}>Requires owner/admin MFA and an operator-configured AI provider. A review may update backend eligibility; ambiguous output is sent to manual review.</p></article>
      <article className="panel panel-pad"><div className="eyebrow">EXCLUSION AND EVIDENCE</div><div className="data-row"><span>Backend eligibility</span><strong>{game.eligibility}</strong></div><div className="data-row"><span>Decision explanation</span><strong>{game.exclusionReason ?? "No active exclusion rule matched."}</strong></div>{game.exclusions.length ? game.exclusions.map((item, index) => <div className="data-row" key={index}><span>{item.decision} · {item.policyVersion}</span><strong>{item.reason}</strong></div>) : null}<p className="muted" style={{ lineHeight: 1.6 }}>Public statistics do not show retention, revenue, private analytics, legal ownership, or sale authority. Those fields remain unknown.</p></article>
    </section>
  </>;
}
