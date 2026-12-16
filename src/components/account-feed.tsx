"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type FeedItem = { id: string; title?: string; body?: string; kind?: string; readAt?: string | null; createdAt: string; summary?: string; eventType?: string; objectType?: string | null; objectId?: string | null };
export function AccountFeed({ mode }: { mode: "notifications" | "activity" }) {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(mode === "notifications" ? "/api/v1/notifications" : "/api/v1/activity", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Sign in to view this page.");
      setItems(body.data);
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load account history."); }
    finally { setLoading(false); }
  }, [mode]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  async function markRead(id: string, read: boolean) {
    const response = await fetch(`/api/v1/notifications/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ read }) });
    if (!response.ok) { const body = await response.json(); setMessage(body.error ?? "Could not update notification."); return; }
    await load();
  }
  if (loading) return <section className="panel empty-state"><p>Loading {mode}…</p></section>;
  if (message.includes("Sign in")) return <section className="panel empty-state"><h2>Sign in to continue</h2><p>{message}</p><Link className="button button-primary" href="/sign-in">Sign in</Link></section>;
  if (message) return <section className="panel empty-state"><p className="error-text">{message}</p><button className="button" onClick={() => void load()}>Retry</button></section>;
  if (!items.length) return <section className="panel empty-state"><h2>No {mode} yet</h2><p>Account events and delivery updates will appear here when they are created by real actions.</p></section>;
  return <div className="stack">{items.map((item) => <article className="panel panel-pad" key={item.id}><div className="page-head" style={{ margin: 0, alignItems: "center" }}><div><strong>{item.title ?? item.summary}</strong><p className="muted" style={{ marginTop: 5, fontSize: 12 }}>{item.kind ?? item.eventType} · {new Date(item.createdAt).toLocaleString()}</p></div>{mode === "notifications" && <span className={`status-pill${item.readAt ? "" : " status-running"}`}>{item.readAt ? "Read" : "Unread"}</span>}</div>{item.body && <p className="muted" style={{ lineHeight: 1.6 }}>{item.body}</p>}{item.objectType === "game" && item.objectId && <Link style={{ color: "#a9b8ff" }} href={`/games/${item.objectId}`}>Open game research</Link>}{mode === "notifications" && <button className="button button-small" style={{ marginTop: 10 }} onClick={() => void markRead(item.id, !item.readAt)}>{item.readAt ? "Mark unread" : "Mark read"}</button>}</article>)}</div>;
}
