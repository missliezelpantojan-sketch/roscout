"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StepUpPanel } from "@/components/step-up-panel";

type ScannerData = {
  control: { state: string; desiredState: string; lastError?: string | null };
  worker: { alive: boolean; lastSeenAt: string | null; id: string | null };
  discovery: { enabled: boolean; policyVersion: string | null; reason: string | null; sources: Array<{ source: string; enabled: boolean; policyVersion: string | null; reason: string | null }> };
  queue: Record<string, number>;
  activeQueryCount: number;
  recentRuns: Array<{ id: string; status: string; source: string; errorCode: string | null; createdAt: string; query: { phrase: string; category: string } | null }>;
};
type Query = { id: string; phrase: string; category: string; source: string; active: boolean; lastRunAt: string | null; resultCount: number; errorCount: number; weight: number };
const labels: Record<string, string> = { STOPPED: "Stopped", STARTING: "Starting", RUNNING: "Running", PAUSING: "Pausing", STOPPING: "Stopping", DEGRADED: "Degraded", ERROR: "Error" };

export function ScannerView() {
  const [data, setData] = useState<ScannerData | null>(null);
  const [queries, setQueries] = useState<Query[]>([]);
  const [reason, setReason] = useState("");
  const [phrase, setPhrase] = useState("");
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [steppedUp, setSteppedUp] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [statusResponse, queryResponse] = await Promise.all([fetch("/api/v1/scanner", { cache: "no-store" }), fetch("/api/v1/scanner/queries", { cache: "no-store" })]);
      const status = await statusResponse.json(); const queryData = await queryResponse.json();
      if (!statusResponse.ok) throw new Error(status.error ?? "Scanner controls are restricted to administrators.");
      if (!queryResponse.ok) throw new Error(queryData.error ?? "Could not load scanner queries.");
      setData(status); setQueries(queryData.data); setMessage("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Scanner status unavailable."); }
    finally { setLoading(false); }
  }, []);
  // Refreshes displayed status only. Provider scan frequency is controlled by
  // the worker schedule and provider rate limits.
  useEffect(() => { const initial = window.setTimeout(() => void load(), 0); const timer = window.setInterval(() => void load(), 30000); return () => { window.clearTimeout(initial); window.clearInterval(timer); }; }, [load]);

  async function send(path: string, method: string, body: unknown) {
    const response = await fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Scanner action failed.");
    setMessage(result.message ?? "Saved."); await load();
  }
  async function doAction(action: "start" | "pause" | "resume" | "stop") {
    try { await send("/api/v1/scanner", "POST", { action, reason }); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "Scanner action failed."); }
  }
  async function addQuery(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try { await send("/api/v1/scanner/queries", "POST", { phrase, category, reason }); setPhrase(""); setCategory(""); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "Could not save search phrase."); }
  }
  async function toggleQuery(query: Query) {
    try { await send(`/api/v1/scanner/queries/${query.id}`, "PATCH", { active: !query.active, reason }); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "Could not update phrase."); }
  }

  if (loading && !data && !error) return <section className="panel empty-state"><p>Reading persistent scanner state…</p></section>;
  if (error) return <section className="panel empty-state"><h2>Scanner controls unavailable</h2><p className={error.includes("permission") || error.includes("administrator") ? "muted" : "error-text"}>{error}</p>{error.toLowerCase().includes("sign in") ? <Link className="button button-primary" href="/sign-in">Sign in</Link> : error.includes("Verify your authenticator") ? <StepUpPanel onVerified={() => { setSteppedUp(true); void load(); }} /> : <Link className="button" href="/settings">Open settings</Link>}</section>;
  if (!data) return null;
  const state = data.control.state;
  return <>
    {message && <p className="form-message" role="status">{message}</p>}
    <section className="grid-2">
      <article className="panel panel-pad"><div className="eyebrow">SCANNER STATE</div><div className="page-head" style={{ alignItems: "center", margin: "9px 0 0" }}><div><h2 style={{ margin: 0, fontSize: 22 }}>{labels[state] ?? state}</h2><p>Requested state: {labels[data.control.desiredState] ?? data.control.desiredState}</p></div><span className={`status-pill${state === "RUNNING" ? " status-running" : ["DEGRADED", "ERROR"].includes(state) ? " status-degraded" : ""}`}>{state}</span></div><div className="data-row"><span>Independent worker</span><strong className={data.worker.alive ? "success-text" : "error-text"}>{data.worker.alive ? "Heartbeat current" : "Heartbeat stale or unavailable"}</strong></div><div className="data-row"><span>Last heartbeat</span><strong>{data.worker.lastSeenAt ? new Date(data.worker.lastSeenAt).toLocaleString() : "Never"}</strong></div><div className="data-row"><span>Queue waiting / active / delayed / failed</span><strong>{data.queue.waiting ?? 0} / {data.queue.active ?? 0} / {data.queue.delayed ?? 0} / {data.queue.failed ?? 0}</strong></div><div className="data-row"><span>Active discovery queries</span><strong>{data.activeQueryCount}</strong></div>
        <label className="field" style={{ marginTop: 12 }}>Reason for this scanner action<input className="control" minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required and recorded in the audit log" /></label>
        <div className="page-actions" style={{ marginTop: 12 }}>{["STOPPED", "ERROR"].includes(state) && <button className="button button-primary" disabled={!steppedUp || reason.trim().length < 5} onClick={() => void doAction("start")}>Start scanner</button>}{state === "RUNNING" && <><button className="button" disabled={!steppedUp || reason.trim().length < 5} onClick={() => void doAction("pause")}>Pause</button><button className="button button-danger" disabled={!steppedUp || reason.trim().length < 5} onClick={() => void doAction("stop")}>Stop</button></>}{state === "PAUSING" && <><button className="button button-primary" disabled={!steppedUp || reason.trim().length < 5} onClick={() => void doAction("resume")}>Resume</button><button className="button button-danger" disabled={!steppedUp || reason.trim().length < 5} onClick={() => void doAction("stop")}>Stop</button></>}{state === "DEGRADED" && <button className="button button-danger" disabled={!steppedUp || reason.trim().length < 5} onClick={() => void doAction("stop")}>Stop degraded scanner</button>}{["STARTING", "STOPPING"].includes(state) && <span className="muted">Waiting for worker transition…</span>}</div>
      </article>
      <article className="panel panel-pad"><div className="eyebrow">DISCOVERY SOURCES</div><h2 style={{ margin: "9px 0", fontSize: 18 }}>{data.discovery.enabled ? "At least one source is enabled" : "All sources are disabled"}</h2>{data.discovery.sources.map((source) => <div className="data-row" key={source.source}><span>{source.source === "rotrends-authorized-feed" ? "RoTrends analytics" : "Roblox web search"}</span><strong className={source.enabled ? "success-text" : "muted"}>{source.enabled ? `Enabled · ${source.policyVersion}` : source.reason}</strong></div>)}<p className="muted" style={{ fontSize: 11, lineHeight: 1.6 }}>RoTrends supplies third-party analytics with source URLs and RoScout observation timestamps. Roblox web search remains experimental and separately gated.</p><a className="button button-small" href="https://www.rotrends.com/" target="_blank" rel="noopener noreferrer">Open RoTrends ↗</a> <Link className="button button-small" href="/integrations">Integration Center</Link></article>
    </section>
    {!steppedUp && <StepUpPanel onVerified={() => setSteppedUp(true)} />}
    <section className="panel panel-pad" style={{ marginTop: 14 }}><div className="eyebrow">SEARCH PHRASES AND CATEGORIES</div><form className="grid-2" onSubmit={addQuery} style={{ marginTop: 12 }}><label className="field">Search phrase<input className="control" minLength={2} maxLength={100} required value={phrase} onChange={(event) => setPhrase(event.target.value)} /></label><label className="field">Category<input className="control" minLength={2} maxLength={60} required value={category} onChange={(event) => setCategory(event.target.value)} /></label><button className="button button-primary" disabled={!steppedUp || reason.trim().length < 5}>Add phrase</button></form><div className="table-wrap" style={{ marginTop: 15 }}><table className="data-table"><thead><tr><th>Phrase</th><th>Category</th><th>Source</th><th>Status</th><th>Last run</th><th>Results / errors</th><th>Action</th></tr></thead><tbody>{queries.map((query) => <tr key={query.id}><td>{query.phrase}</td><td>{query.category}</td><td>{query.source === "rotrends-authorized-feed" ? "RoTrends" : "Roblox search"}</td><td>{query.active ? "Active" : "Paused"}</td><td>{query.lastRunAt ? new Date(query.lastRunAt).toLocaleString() : "Never"}</td><td>{query.resultCount} / {query.errorCount}</td><td><button className="button button-small" disabled={!steppedUp || reason.trim().length < 5} onClick={() => void toggleQuery(query)}>{query.active ? "Pause" : "Enable"}</button></td></tr>)}</tbody></table></div></section>
    <section className="panel panel-pad" style={{ marginTop: 14 }}><div className="eyebrow">RECENT SCAN RUNS</div><div className="table-wrap"><table className="data-table"><thead><tr><th>Created</th><th>Query</th><th>Status</th><th>Source</th><th>Code</th></tr></thead><tbody>{data.recentRuns.map((run) => <tr key={run.id}><td>{new Date(run.createdAt).toLocaleString()}</td><td>{run.query?.phrase ?? "cycle"}</td><td>{run.status}</td><td>{run.source}</td><td>{run.errorCode ?? "—"}</td></tr>)}</tbody></table></div><Link className="button button-small" href="/scan-history">Full scan history</Link></section>
  </>;
}
