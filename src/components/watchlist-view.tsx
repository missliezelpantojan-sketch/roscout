"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GameCard, type GameCardData } from "@/components/game-card";

type Entry = { id: string; note: string | null; createdAt: string; game: GameCardData; collection: { id: string; name: string } | null };
export function WatchlistView() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [folders, setFolders] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/watchlist", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Sign in to view your watchlist.");
      setEntries(body.data);
      setNotes(Object.fromEntries((body.data as Entry[]).map((entry) => [entry.id, entry.note ?? ""])));
      setFolders(Object.fromEntries((body.data as Entry[]).map((entry) => [entry.id, entry.collection?.name ?? ""])));
      setMessage("");
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Could not load your watchlist."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  async function update(entryId: string) {
    setMessage("");
    const response = await fetch(`/api/v1/watchlist/${entryId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ note: notes[entryId] || null, collectionName: folders[entryId] || null }) });
    const body = await response.json();
    if (!response.ok) { setMessage(body.error ?? "Could not update this entry."); return; }
    setMessage("Watchlist entry updated.");
    await load();
  }
  async function remove(entryId: string) {
    const response = await fetch(`/api/v1/watchlist/${entryId}`, { method: "DELETE" });
    const body = await response.json();
    if (!response.ok) { setMessage(body.error ?? "Could not remove this entry."); return; }
    await load();
  }
  if (loading) return <section className="panel empty-state"><p>Loading saved games…</p></section>;
  if (message.includes("Sign in")) return <section className="panel empty-state"><h2>Sign in to open your private watchlist</h2><p>{message}</p><Link className="button button-primary" href="/sign-in">Sign in</Link></section>;
  return <>
    {message && <p className="form-message" role="status">{message}</p>}
    {!entries.length ? <section className="panel empty-state"><h2>Your watchlist is empty</h2><p>Save a qualified opportunity to keep its history and private notes here.</p><Link className="button button-primary" href="/discover">Discover games</Link></section> : <div className="stack">{entries.map((entry) => <section key={entry.id} className="panel panel-pad">
      <GameCard game={entry.game} />
      <div className="grid-2" style={{ marginTop: 12 }}><label className="field">Private note<textarea className="control" rows={3} maxLength={1000} value={notes[entry.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [entry.id]: event.target.value }))} placeholder="What do you want to track?" /></label><label className="field">Folder<input className="control" maxLength={60} value={folders[entry.id] ?? ""} onChange={(event) => setFolders((current) => ({ ...current, [entry.id]: event.target.value }))} placeholder="e.g. Compare later" /></label></div>
      <div className="page-actions" style={{ marginTop: 10 }}><button className="button button-small button-primary" onClick={() => void update(entry.id)}>Save note and folder</button><button className="button button-small button-danger" onClick={() => void remove(entry.id)}>Remove</button><span className="muted" style={{ fontSize: 11 }}>Saved {new Date(entry.createdAt).toLocaleString()} · user-private</span></div>
    </section>)}</div>}
  </>;
}
