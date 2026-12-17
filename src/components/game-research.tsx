"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Observation = { id: string; metric: "CCU" | "VISITS" | "FAVORITES" | "RANK" | "RANK_CHANGE_DAY" | "RANK_CHANGE_WEEK" | "RANK_CHANGE_MONTH" | "AVG_SESSION_DURATION_ESTIMATE" | "EARNING_RANK" | "LIKE_RATIO" | "UP_VOTES" | "DOWN_VOTES"; value: string | null; source: string; sourceUrl: string | null; sourceUpdatedAt: string | null; observedAt: string; freshnessSeconds: number | null };
type Factor = { score: number | null; weight: number; explanation: string; evidence: string[] };
type Game = {
  id: string; title: string; description: string | null; universeId: string; placeId: string | null; creatorId: string | null; creatorName: string | null; creatorType: string | null; thumbnailUrl: string | null; gameUrl: string; currentCcu: string | null; totalVisits: string | null; favorites: string | null; category: string | null; eligibility: string; exclusionReason: string | null; discoverySource: string | null; discoveredAt: string | null; lastObservedAt: string | null; lastVerifiedAt: string | null;
  observations: Observation[]; scoreRecords: Array<{ potential: number | null; confidence: number | null; version: string; factors: { potential?: Record<string, Factor>; confidence?: Record<string, Factor> }; reasons: unknown; scoredAt: string }>; exclusions: Array<{ decision: string; reason: string; policyVersion: string; createdAt: string }>; reviews: Array<{ status: string; titleAnalysis: unknown; imageAnalysis: unknown; reason: string | null; reviewedAt: string }>;
};

function count(value: string | null) { if (value == null) return "Unavailable"; const parsed = Number(value); return Number.isFinite(parsed) ? Intl.NumberFormat("en", { notation: parsed > 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(parsed) : "Unavailable"; }
function age(when: string | null, now: number) { if (!when) return "Unknown"; const hours = Math.max(0, (now - new Date(when).getTime()) / 3_600_000); return hours < 1 ? `${Math.max(1, Math.floor(hours * 60))}m ago` : hours < 48 ? `${hours.toFixed(1)}h ago` : `${(hours / 24).toFixed(1)}d ago`; }
const metricLabels: Record<Observation["metric"], string> = { CCU: "Concurrent players", VISITS: "Visits", FAVORITES: "Favorites", RANK: "Global rank", RANK_CHANGE_DAY: "Global rank shift (1d)", RANK_CHANGE_WEEK: "Global rank shift (1w)", RANK_CHANGE_MONTH: "Global rank shift (1m)", AVG_SESSION_DURATION_ESTIMATE: "Estimated average session duration (provider scale)", EARNING_RANK: "Earning rank", LIKE_RATIO: "Like ratio", UP_VOTES: "Up votes", DOWN_VOTES: "Down votes" };

export function GameResearch({ gameId }: { gameId: string }) {
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [range, setRange] = useState<"24h" | "48h" | "7d">("48h");
  const [now, setNow] = useState(0);
  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/v1/games/${gameId}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Game not found.");
      setGame(body); setNow(Date.now()); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Game not found."); }
  }, [gameId]);
  useEffect(() => {
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30_000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [load]);
  const ccuHistory = useMemo(() => (game?.observations ?? []).filter((item) => item.metric === "CCU").slice().reverse(), [game]);
  const rotrendsSignals = useMemo(() => {
    const latest = new Map<Observation["metric"], Observation>();
    for (const item of game?.observations ?? []) if (item.source === "rotrends-authorized-api" && !latest.has(item.metric)) latest.set(item.metric, item);
    return [...latest.values()];
  }, [game]);
  const latestMetrics = useMemo(() => {
    const latest = new Map<Observation["metric"], Observation>();
    for (const item of game?.observations ?? []) if (!latest.has(item.metric)) latest.set(item.metric, item);
    return latest;
  }, [game]);
  if (error) return <section className="panel empty-state"><h2>Research data unavailable</h2><p>{error}</p><Link className="button" href="/discover">Back to discover</Link></section>;
  if (!game) return <section className="panel empty-state"><p>Loading source observations…</p></section>;
  const score = game.scoreRecords[0];
  const factors = score?.factors;
  const maxCcu = Math.max(1, ...ccuHistory.map((item) => Number(item.value ?? 0)));
  const chartPoints = ccuHistory.filter((item) => now > 0 && now - new Date(item.observedAt).getTime() <= ({ "24h": 24, "48h": 48, "7d": 168 }[range] * 3_600_000));
  const chartMax = Math.max(1, ...chartPoints.map((item) => Number(item.value ?? 0)));
  const polyline = chartPoints.map((item, index) => `${chartPoints.length < 2 ? 250 : (index / (chartPoints.length - 1)) * 480 + 10},${145 - (Number(item.value ?? 0) / chartMax) * 125}`).join(" ");
  const metricValue = (metric: Observation["metric"]) => {
    const item = latestMetrics.get(metric);
    if (!item?.value) return "—";
    const value = Number(item.value);
    if (!Number.isFinite(value)) return "—";
    if (metric === "LIKE_RATIO") return `${(value <= 1 ? value * 100 : value).toFixed(1)}%`;
    return count(item.value);
  };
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
      <article className="panel panel-pad"><div className="eyebrow">LIVE VIEW · PUBLIC AND AUTHORIZED METRICS</div><div className="grid-2" style={{ gap: 8, marginTop: 12 }}>{[["CCU", count(game.currentCcu)], ["VISITS", count(game.totalVisits)], ["FAVORITES", count(game.favorites)], ["LIKE RATIO", metricValue("LIKE_RATIO")], ["EARNING RANK", metricValue("EARNING_RANK")], ["AVG. SESSION", metricValue("AVG_SESSION_DURATION_ESTIMATE")]].map(([label, value]) => { const metric = label === "CCU" ? "CCU" : label === "VISITS" ? "VISITS" : label === "FAVORITES" ? "FAVORITES" : label === "LIKE RATIO" ? "LIKE_RATIO" : label === "EARNING RANK" ? "EARNING_RANK" : "AVG_SESSION_DURATION_ESTIMATE"; const observation = latestMetrics.get(metric as Observation["metric"]); return <div className="panel panel-pad" key={label} style={{ padding: 11, background: "#11141b" }}><small className="muted" style={{ letterSpacing: 1 }}>{label}</small><strong style={{ display: "block", fontSize: 20, marginTop: 5 }}>{value}</strong><small className="muted">{observation ? `${observation.source} · ${age(observation.observedAt, now)}` : "Source observation unavailable"}</small></div>; })}</div><p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>Revenue amounts are not available from these sources. Earning rank is a ranking signal, not a revenue figure. Page refreshes every 30 seconds; source values update on each provider&apos;s schedule.</p><div className="data-row"><span>Category · universe · place</span><strong>{game.category ?? "Unclassified"} · {game.universeId} · {game.placeId ?? "—"}</strong></div><div className="data-row"><span>Last observation</span><strong>{age(game.lastObservedAt, now)} · {game.lastObservedAt ? new Date(game.lastObservedAt).toLocaleString() : "unknown"}</strong></div><div className="data-row"><span>Discovery source</span><strong>{game.discoverySource ?? "Unknown"}</strong></div></article>
    </section>
    {rotrendsSignals.length > 0 && <section className="panel panel-pad" style={{ marginTop: 14 }}><div className="eyebrow">ROTRENDS ANALYTICS SOURCE SNAPSHOT</div><p className="muted" style={{ lineHeight: 1.6 }}>Third-party analytics reproduced with RoTrends attribution. Every value below is the last RoScout observation time; provider update times and session-duration units are not inferred.</p><div className="table-wrap"><table className="data-table"><thead><tr><th>Metric</th><th>Reported value</th><th>Observed</th><th>Source</th></tr></thead><tbody>{rotrendsSignals.map((item) => <tr key={item.id}><td>{metricLabels[item.metric]}</td><td>{count(item.value)}</td><td>{new Date(item.observedAt).toLocaleString()}</td><td>{item.sourceUrl ? <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#a9b8ff" }}>RoTrends data ↗</a> : "RoTrends"}</td></tr>)}</tbody></table></div></section>}
    <section className="grid-2" style={{ marginTop: 14 }}>
      <article className="panel panel-pad"><div className="eyebrow">OPPORTUNITY POTENTIAL</div><h2 style={{ margin: "8px 0 14px", fontSize: 30 }}>{score?.potential == null ? "Not scored" : `${score.potential} / 100`}</h2><div className="score-grid">{Object.entries(factors?.potential ?? {}).map(([key, factor]) => <div className="score-factor" key={key}><div className="score-factor-top"><span>{key}</span><strong>{factor.score == null ? "—" : `${factor.score}/100`}</strong></div><p>{factor.explanation}</p>{factor.evidence.map((item, index) => <p key={index} style={{ color: "#b9c6ff" }}>{item}</p>)}</div>)}</div><p className="muted" style={{ fontSize: 11 }}>Scoring version: {score?.version ?? "none"}. Missing or unsupported factors are omitted from weighted potential.</p></article>
      <article className="panel panel-pad"><div className="eyebrow">DATA CONFIDENCE</div><h2 style={{ margin: "8px 0 14px", fontSize: 30 }}>{score?.confidence == null ? "Not calculated" : `${score.confidence}%`}</h2><div className="score-grid">{Object.entries(factors?.confidence ?? {}).map(([key, factor]) => <div className="score-factor" key={key}><div className="score-factor-top"><span>{key.replace(/([A-Z])/g, " $1")}</span><strong>{factor.score == null ? "—" : `${factor.score}/100`}</strong></div><p>{factor.explanation}</p></div>)}</div><p className="muted" style={{ fontSize: 11 }}>Confidence is separate from potential. It does not represent prediction accuracy until independently calibrated.</p></article>
    </section>
    <section className="panel panel-pad" style={{ marginTop: 14 }}><div className="page-actions" style={{ alignItems: "center", justifyContent: "space-between" }}><div><div className="eyebrow">PLAYER ACTIVITY HISTORY</div><h2 style={{ fontSize: 17, margin: "8px 0 12px" }}>Concurrent players</h2></div><div className="page-actions">{(["24h", "48h", "7d"] as const).map((value) => <button className={`button button-small${range === value ? " button-primary" : ""}`} key={value} onClick={() => setRange(value)}>{value}</button>)}</div></div>{chartPoints.length > 1 ? <div style={{ border: "1px solid #252a35", borderRadius: 12, padding: "12px 8px", background: "#101218" }}><div style={{ display: "flex", justifyContent: "space-between", color: "#8d95a5", fontSize: 11, padding: "0 10px 8px" }}><span>Peak {count(String(chartMax))}</span><span>{chartPoints.length} source observations</span></div><svg viewBox="0 0 500 160" role="img" aria-label={`Concurrent player history, ${range}`} style={{ width: "100%", height: 210 }}><path d={`M ${polyline.replaceAll(" ", " L ")} L 490 150 L 10 150 Z`} fill="rgba(88,101,242,.16)" /><polyline points={polyline} fill="none" stroke="#5865f2" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />{chartPoints.map((item, index) => { const x = chartPoints.length < 2 ? 250 : (index / (chartPoints.length - 1)) * 480 + 10; const y = 145 - (Number(item.value ?? 0) / chartMax) * 125; return <circle key={item.id} cx={x} cy={y} r="3.5" fill="#b9c4ff"><title>{count(item.value)} CCU · {new Date(item.observedAt).toLocaleString()}</title></circle>; })}</svg></div> : <p className="muted">Not enough observations in the selected range for a trend chart. The chart will fill as the source records new readings.</p>}{ccuHistory.length ? <div className="table-wrap" style={{ marginTop: 12 }}><table className="data-table"><thead><tr><th>Observed at</th><th>CCU</th><th>Change from previous</th><th>Source</th></tr></thead><tbody>{ccuHistory.map((item, index) => { const previous = index > 0 ? Number(ccuHistory[index - 1].value ?? 0) : null; const current = Number(item.value ?? 0); const change = previous && previous > 0 ? ((current - previous) / previous) * 100 : null; return <tr key={item.id}><td>{new Date(item.observedAt).toLocaleString()}</td><td><strong>{count(item.value)}</strong><div style={{ marginTop: 6, width: 180, maxWidth: "100%", height: 5, borderRadius: 99, background: "#292f3a" }}><div style={{ height: 5, width: `${Math.max(1, (current / maxCcu) * 100)}%`, borderRadius: 99, background: "#5865f2" }} /></div></td><td>{change == null ? "Baseline" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}</td><td>{item.sourceUrl ? <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#b9c4ff" }}>{item.source} ↗</a> : item.source}</td></tr>; })}</tbody></table></div> : <p className="muted">No historical player observations are stored yet. Historical trends are not estimated from a single reading.</p>}</section>
    <section className="grid-2" style={{ marginTop: 14 }}>
      <article className="panel panel-pad"><div className="eyebrow">AI TITLE AND THUMBNAIL REVIEW</div>{game.reviews.length ? game.reviews.map((review) => <div key={review.reviewedAt}><div className="data-row"><span>Status</span><strong>{review.status}</strong></div><div className="data-row"><span>Reviewed at</span><strong>{new Date(review.reviewedAt).toLocaleString()}</strong></div><pre style={{ overflow: "auto", whiteSpace: "pre-wrap", color: "#c0c7d4", fontSize: 11 }}>{JSON.stringify({ title: review.titleAnalysis, thumbnail: review.imageAnalysis }, null, 2)}</pre><p className="muted">{review.reason}</p></div>) : <p className="muted">AI review has not run. Title and thumbnail quality are not claimed. Original image URL: {game.thumbnailUrl ?? "unavailable"}</p>}<div className="page-actions"><button className="button button-small" onClick={() => void requestReview()} disabled={reviewBusy || !game.thumbnailUrl}>{reviewBusy ? "Reviewing…" : "Run AI review"}</button><span className="muted" role="status">{reviewMessage}</span></div><p className="muted" style={{ fontSize: 11 }}>Requires owner/admin MFA and an operator-configured AI provider. A review may update backend eligibility; ambiguous output is sent to manual review.</p></article>
      <article className="panel panel-pad"><div className="eyebrow">EXCLUSION AND EVIDENCE</div><div className="data-row"><span>Backend eligibility</span><strong>{game.eligibility}</strong></div><div className="data-row"><span>Decision explanation</span><strong>{game.exclusionReason ?? "No active exclusion rule matched."}</strong></div>{game.exclusions.length ? game.exclusions.map((item, index) => <div className="data-row" key={index}><span>{item.decision} · {item.policyVersion}</span><strong>{item.reason}</strong></div>) : null}<p className="muted" style={{ lineHeight: 1.6 }}>Public statistics do not show retention, revenue, private analytics, legal ownership, or sale authority. Those fields remain unknown.</p></article>
    </section>
  </>;
}
