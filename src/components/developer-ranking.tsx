"use client";

import { useCallback, useEffect, useState } from "react";

type Developer = { rank: number; creatorId: string; creatorName: string; concurrentPlayers: string | null; visits: string | null; favorites: string | null; qualifiedGames: number };
type Ranking = { data: Developer[]; observedAt: string | null; basis: string };
const count = (value: string | null) => value == null ? "Unavailable" : Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value));

export function DeveloperRanking() {
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/developers/ranking", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Developer rankings are unavailable.");
      setRanking(body);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Developer rankings are unavailable."); }
  }, []);
  useEffect(() => {
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30_000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [load]);
  if (error) return <section className="panel empty-state"><h2>Rankings unavailable</h2><p className="error-text">{error}</p><button className="button" onClick={() => void load()}>Retry</button></section>;
  if (!ranking) return <section className="panel empty-state"><p>Loading observed developer metrics…</p></section>;
  return <>
    <section className="panel panel-pad" style={{ marginBottom: 14 }}><div className="eyebrow">RANKING METHOD</div><p className="muted" style={{ lineHeight: 1.6 }}>{ranking.basis}</p><p className="muted" style={{ fontSize: 11 }}>Latest source observation: {ranking.observedAt ? new Date(ranking.observedAt).toLocaleString() : "none yet"} · page refreshes every 30 seconds.</p></section>
    {ranking.data.length ? <section className="panel table-wrap"><table className="data-table"><thead><tr><th>Developer Rank</th><th>Developer</th><th>Qualified games</th><th>Current CCU*</th><th>Visits*</th><th>Favorites*</th></tr></thead><tbody>{ranking.data.map((dev) => <tr key={dev.creatorId}><td><strong>#{dev.rank}</strong></td><td>{dev.creatorName}<br /><small className="muted">Roblox creator ID {dev.creatorId}</small></td><td>{dev.qualifiedGames}</td><td>{count(dev.concurrentPlayers)}</td><td>{count(dev.visits)}</td><td>{count(dev.favorites)}</td></tr>)}</tbody></table></section> : <section className="panel empty-state"><p>No qualified games with attributed creator IDs have been observed yet.</p></section>}
    <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>*Totals combine public metrics from games in RoScout’s qualified dataset. Private revenue, ownership, and full developer portfolios are unavailable here.</p>
  </>;
}
