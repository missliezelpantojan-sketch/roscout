"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { GameCard, type GameCardData } from "@/components/game-card";

type FeedResponse = { data: GameCardData[]; page: number; pageSize: number; total: number; categories: string[] };

export function DiscoverFeed() {
  const [feed, setFeed] = useState<FeedResponse>({ data: [], page: 1, pageSize: 18, total: 0, categories: [] });
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [minCcu, setMinCcu] = useState("100");
  const [maxCcu, setMaxCcu] = useState("");
  const [onlyWithDiscord, setOnlyWithDiscord] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), pageSize: "18", minCcu: String(Math.max(0, Number(minCcu) || 0)) });
    if (maxCcu) params.set("maxCcu", String(Math.max(0, Number(maxCcu) || 0)));
    if (onlyWithDiscord) params.set("hasDiscord", "true");
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("category", category);
    try {
      const response = await fetch(`/api/v1/discover?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load opportunities.");
      setFeed(data as FeedResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load opportunities.");
    } finally { setLoading(false); }
  }, [page, query, category, minCcu, maxCcu, onlyWithDiscord]);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOnlyWithDiscord(localStorage.getItem("roscout.onlyWithDiscord") === "true");
      setMinCcu(localStorage.getItem("roscout.minCcu") ?? "100");
      setMaxCcu(localStorage.getItem("roscout.maxCcu") ?? "");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function save(gameId: string) {
    setMessage("");
    try {
      const response = await fetch("/api/v1/watchlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gameId }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? (response.status === 401 ? "Sign in to save games." : "Could not save this game."));
      setSaved((current) => ({ ...current, [gameId]: true }));
      setMessage("Saved to your watchlist.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not save this game.");
    }
  }

  const pages = Math.max(1, Math.ceil(feed.total / feed.pageSize));
  return <>
    <form className="panel filters" onSubmit={(event) => { event.preventDefault(); setPage(1); void load(); }}>
      <label className="field filter-search">Search opportunities<input className="control" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Title or creator" /></label>
      <label className="field filter-field">Category<select className="control" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}><option value="all">All categories</option>{feed.categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="field filter-field">Minimum CCU<input className="control" type="number" min="0" step="1" value={minCcu} onChange={(event) => { setMinCcu(event.target.value); localStorage.setItem("roscout.minCcu", event.target.value); }} /></label>
      <label className="field filter-field">Maximum CCU<input className="control" type="number" min="0" step="1" placeholder="No limit" value={maxCcu} onChange={(event) => { setMaxCcu(event.target.value); localStorage.setItem("roscout.maxCcu", event.target.value); }} /></label>
      <label className="field filter-field" style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={onlyWithDiscord} onChange={(event) => { setOnlyWithDiscord(event.target.checked); localStorage.setItem("roscout.onlyWithDiscord", String(event.target.checked)); }} /> Only games with creator Discord</label>
      <div style={{ alignSelf: "end" }}><button className="button button-primary" type="submit">Apply filters</button></div>
    </form>
    <div className="page-head" style={{ alignItems: "center", marginBottom: 14 }}>
      <p>{loading ? "Refreshing verified public data…" : `${feed.total.toLocaleString()} qualified opportunities`}</p>
      <span className="muted" style={{ fontSize: 11 }}>List refreshes every 30 seconds · source timestamps shown per game · excluded and review-needed games are filtered by the API.</span>
    </div>
    {message && <p className="form-message" role="status">{message}{message.includes("Sign in") && <> <Link href="/sign-in" style={{ color: "#a9b8ff" }}>Sign in</Link></>}</p>}
    {error ? <section className="panel empty-state"><h2>Opportunities could not be loaded</h2><p className="error-text">{error}</p><button className="button" onClick={() => void load()}>Try again</button></section> : loading ? <section className="panel empty-state" aria-live="polite"><p>Loading public game observations…</p></section> : feed.data.length === 0 ? <section className="panel empty-state"><h2>No qualified games match these filters</h2><p>RoScout does not invent example games or statistics. The feed populates after an operator enables a reviewed source such as the authorized RoTrends feed, or when other real source observations are added.</p><Link className="button" href="/settings">Check service setup</Link></section> : <section className="games-grid" aria-label="Qualified Roblox game opportunities">{feed.data.map((game) => <GameCard key={game.id} game={game} onSave={save} saved={Boolean(saved[game.id])} />)}</section>}
    {feed.total > feed.pageSize && <nav className="pagination" aria-label="Opportunity pages"><button className="button button-small" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pages}</span><button className="button button-small" disabled={page >= pages || loading} onClick={() => setPage((value) => value + 1)}>Next</button></nav>}
  </>;
}
