"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { StepUpPanel } from "@/components/step-up-panel";
import { ScoutLeadEditor } from "@/components/scout-lead-editor";
import type { ScoutingData } from "@/components/scouting-types";

async function requestJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? body.message ?? `Request failed (${response.status}).`);
  return body as T;
}

function titleCase(value: string) { return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (character) => character.toUpperCase()); }

export function ScoutingView() {
  const [stepUp, setStepUp] = useState(false);
  const [data, setData] = useState<ScoutingData>({ leads: [], availableGames: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [gameId, setGameId] = useState("");
  const [createReason, setCreateReason] = useState("Start manual review for a possible LiveOps partnership.");
  const [filterStatus, setFilterStatus] = useState("ALL");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const next = await requestJson<ScoutingData>("/api/v1/scouting", { cache: "no-store" });
      setData(next);
      setSelectedId((current) => current && next.leads.some((lead) => lead.id === current) ? current : next.leads[0]?.id ?? "");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Scouting pipeline is unavailable.";
      setError(message);
      if (message.includes("Verify your authenticator")) setStepUp(false);
    } finally { setLoading(false); }
  }, []);

  const selected = useMemo(() => data.leads.find((lead) => lead.id === selectedId) ?? null, [data.leads, selectedId]);
  const visibleLeads = useMemo(() => filterStatus === "ALL" ? data.leads : data.leads.filter((lead) => lead.status === filterStatus), [data.leads, filterStatus]);

  async function createLead(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    try {
      const result = await requestJson<{ lead: { id: string } }>("/api/v1/scouting", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gameId, reason: createReason }) });
      setNotice("Scouting record created."); setGameId(""); await load(); setSelectedId(result.lead.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the scouting record."); }
  }

  async function copyText(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice("Copied to clipboard."); }
    catch { setNotice(`Copy unavailable. Use this group name: ${value}`); }
  }

  return <div className="stack">
    <section className="panel panel-pad"><div className="eyebrow">SCOUT PLAYBOOK</div><div className="grid-2" style={{ marginTop: 10 }}>
      <div><strong>LiveOps</strong><p className="muted">Ongoing game operations and updates, generally weekly or every other week.</p></div>
      <div><strong>Eval</strong><p className="muted">An internal estimate of the game&apos;s 100% value in USD or Robux, based on revenue evidence and potential. It is an estimate, not a guaranteed offer.</p></div>
      <div><strong>“gc”</strong><p className="muted">The scout adds the interested creator and RADON representatives to a group chat named <strong>RADON x (Game Name)</strong>, then shares the game link and analytics.</p></div>
      <div><strong>Scout handoff</strong><p className="muted">Find promising public games, research the creator&apos;s publicly shared contact, and bring an interested creator to the LiveOps review. The RADON team handles next steps.</p></div>
    </div>
      <div className="notice" style={{ marginTop: 10 }}>Only record Discord details you found on an official or creator-shared public page. Do not guess an identity or scrape private servers. Dashboard screenshots are private creator data: upload them only with the creator&apos;s permission. Uncertain game-fit or ownership claims stay in review.</div>
      <div className="page-actions" style={{ marginTop: 12 }}><a className="button button-small" href="https://scout.marzdevelops.win/" target="_blank" rel="noopener noreferrer">Scouting reference ↗</a><a className="button button-small" href="https://creatorexchange.io/" target="_blank" rel="noopener noreferrer">Creator Exchange ↗</a></div>
    </section>

    {!stepUp ? <StepUpPanel onVerified={() => { setError(""); setStepUp(true); void load(); }} /> : <>
      <section className="panel panel-pad"><div className="page-actions" style={{ justifyContent: "space-between" }}><div><div className="eyebrow">QUALIFIED PUBLIC OPPORTUNITIES</div><h2 style={{ margin: "6px 0 0", fontSize: 19 }}>Start a scout record</h2></div><button className="button button-small" onClick={() => void load()} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button></div>
        <form className="grid-2" style={{ marginTop: 12 }} onSubmit={(event) => void createLead(event)}>
          <label className="field">Qualified game<select className="control" required value={gameId} onChange={(event) => setGameId(event.target.value)}><option value="">Choose a discovered game</option>{data.availableGames.map((game) => <option key={game.id} value={game.id}>{game.title} · {game.creatorName ?? "Creator unavailable"} · {game.currentCcu == null ? "CCU unavailable" : `${Number(game.currentCcu).toLocaleString()} CCU`}</option>)}</select></label>
          <label className="field">Why are you opening this record?<input className="control" required minLength={5} maxLength={500} value={createReason} onChange={(event) => setCreateReason(event.target.value)} /></label>
          <button className="button button-primary" disabled={loading || !gameId || createReason.trim().length < 5}>Add to scouting pipeline</button>
        </form>
        <p className="muted" style={{ fontSize: 12 }}>Only games already qualified by RoScout&apos;s evidence and exclusion checks appear here. Excluded and uncertain games cannot be advanced into a partnership packet.</p>
      </section>

      <section className="grid-2" style={{ alignItems: "start" }}>
        <article className="panel panel-pad"><div className="page-actions" style={{ justifyContent: "space-between" }}><div><div className="eyebrow">PRIVATE SCOUT RECORDS</div><h2 style={{ margin: "6px 0 0", fontSize: 19 }}>{data.leads.length} tracked</h2></div><select className="control" aria-label="Filter scouting records" value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)} style={{ maxWidth: 190 }}><option value="ALL">All stages</option>{["NEW", "RESEARCHING", "CONTACTED", "INTERESTED", "GROUP_CHAT_REQUESTED", "GROUP_CHAT_CREATED", "SUBMITTED", "UNDER_REVIEW", "LIVEOPS_ACTIVE", "PASS"].map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}</select></div>
          {loading && <p className="muted">Loading records…</p>}
          {!loading && visibleLeads.length === 0 && <div className="empty-state"><h3>No records in this stage</h3><p>Choose a qualified public opportunity above to begin manual outreach research.</p><Link className="button button-small" href="/discover">Browse discovery</Link></div>}
          <div className="stack" style={{ marginTop: 12 }}>{visibleLeads.map((lead) => <button key={lead.id} type="button" className={`panel panel-pad${lead.id === selectedId ? " scout-record-selected" : ""}`} onClick={() => setSelectedId(lead.id)} style={{ textAlign: "left", cursor: "pointer", width: "100%" }}><div className="page-actions" style={{ justifyContent: "space-between" }}><strong>{lead.game.title}</strong><span className="status-pill">{titleCase(lead.status)}</span></div><p className="muted" style={{ margin: "7px 0" }}>{lead.game.creatorName ?? "Creator unknown"} · {lead.game.currentCcu == null ? "CCU unavailable" : `${Number(lead.game.currentCcu).toLocaleString()} CCU`} · {lead.evidence.length} screenshots</p><small className="muted">Fit: {titleCase(lead.screeningStatus)} · Updated {new Date(lead.updatedAt).toLocaleDateString()}</small></button>)}</div>
        </article>
        <div className="stack">{selected ? <ScoutLeadEditor key={`${selected.id}:${selected.updatedAt}:${selected.evidence.length}`} lead={selected} onSaved={load} onCopy={copyText} /> : <section className="panel empty-state"><h2>Select a scout record</h2><p>Contact notes, fit checks, deal terms, group chat, and private analytics appear here.</p></section>}</div>
      </section>
    </>}
    {(error || notice) && <p className={`form-message ${error ? "error-text" : "success-text"}`} role="status">{error || notice}</p>}
  </div>;
}
