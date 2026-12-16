"use client";

import { useState } from "react";
import { REQUIRED_SCOUT_EVIDENCE, REQUIRED_SCOUT_SCREENING_CHECKS, SCOUT_LEAD_STATUSES, canTransitionScoutLead } from "@/lib/scouting-shared";
import type { ScoutEvidence, ScoutLead } from "@/components/scouting-types";

const labels: Record<string, string> = {
  NEW: "New", RESEARCHING: "Researching", CONTACTED: "Contacted", INTERESTED: "Creator interested",
  GROUP_CHAT_REQUESTED: "Team requested GC", GROUP_CHAT_CREATED: "Group chat created", SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review", LIVEOPS_ACTIVE: "LiveOps active", PASS: "Pass",
  ALREADY_IN_CONTACT: "Already in contact", DUPLICATE_SUBMISSION: "Duplicate submission", TICKET_CLOSED: "Ticket closed",
  TICKET_REMOVED: "Ticket removed", INELIGIBLE: "Does not fit criteria", NO_RESPONSE: "No response", OTHER: "Other"
};

async function requestJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? body.message ?? `Request failed (${response.status}).`);
  return body as T;
}

type EditorProps = { lead: ScoutLead; onSaved: () => Promise<void>; onCopy: (value: string) => Promise<void> };

export function ScoutLeadEditor({ lead, onSaved, onCopy }: EditorProps) {
  const [status, setStatus] = useState(lead.status);
  const [screeningStatus, setScreeningStatus] = useState(lead.screeningStatus);
  const [checks, setChecks] = useState<Record<string, boolean>>(lead.screeningChecks ?? {});
  const [creatorDiscord, setCreatorDiscord] = useState(lead.creatorDiscord ?? "");
  const [creatorDiscordUrl, setCreatorDiscordUrl] = useState(lead.creatorDiscordUrl ?? "");
  const [creatorContactSourceUrl, setCreatorContactSourceUrl] = useState(lead.creatorContactSourceUrl ?? "");
  const [contactNotes, setContactNotes] = useState(lead.contactNotes ?? "");
  const [groupChatUrl, setGroupChatUrl] = useState(lead.groupChatUrl ?? "");
  const [currentOffer, setCurrentOffer] = useState(lead.currentOffer ?? "");
  const [ownership, setOwnership] = useState(lead.expectedOwnershipPercent ?? "");
  const [evaluation, setEvaluation] = useState(lead.evaluationValue ?? "");
  const [evaluationCurrency, setEvaluationCurrency] = useState(lead.evaluationCurrency ?? "");
  const [evaluationBasis, setEvaluationBasis] = useState(lead.evaluationBasis ?? "");
  const [cadence, setCadence] = useState(lead.liveOpsCadence ?? "");
  const [passReason, setPassReason] = useState(lead.passReason ?? "");
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [reason, setReason] = useState("Reviewed the opportunity and updated the scout record.");
  const [handoffConfirmed, setHandoffConfirmed] = useState(false);
  const [creatorPermission, setCreatorPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      await requestJson(`/api/v1/scouting/${lead.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({
        status, screeningStatus, screeningChecks: checks,
        creatorDiscord: creatorDiscord.trim() || null,
        creatorDiscordUrl: creatorDiscordUrl.trim() || null,
        creatorContactSourceUrl: creatorContactSourceUrl.trim() || null,
        contactNotes: contactNotes.trim() || null,
        groupChatUrl: groupChatUrl.trim() || null,
        currentOffer: currentOffer.trim() || null,
        expectedOwnershipPercent: ownership === "" ? null : Number(ownership),
        evaluationValue: evaluation === "" ? null : Number(evaluation),
        evaluationCurrency: evaluationCurrency || null,
        evaluationBasis: evaluationBasis.trim() || null,
        liveOpsCadence: cadence || null,
        passReason: status === "PASS" ? passReason || null : null,
        notes: notes.trim() || null,
        ...(status === "SUBMITTED" ? { handoffConfirmed } : {}),
        reason
      }) });
      setMessage("Scout record saved."); await onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save this scout record."); }
    finally { setBusy(false); }
  }

  const groupChatName = lead.groupChatName ?? `RADON x ${lead.game.title}`;
  const stages = SCOUT_LEAD_STATUSES.filter((value) => canTransitionScoutLead(lead.status as typeof SCOUT_LEAD_STATUSES[number], value));
  const uploadedKinds = new Set(lead.evidence.filter((item) => item.mediaObject?.status === "READY" && item.readableConfirmed && item.currentConfirmed && item.consentConfirmed).map((item) => item.kind));

  return <div className="stack">
    <article className="panel panel-pad"><div className="eyebrow">SCOUT RECORD · {lead.id.slice(-8)}</div><div className="page-actions" style={{ justifyContent: "space-between", alignItems: "flex-start", marginTop: 8 }}><div><h2 style={{ margin: 0, fontSize: 22 }}>{lead.game.title}</h2><p className="muted" style={{ margin: "6px 0" }}>{lead.game.creatorName ?? "Creator unknown"} · {lead.game.currentCcu == null ? "Public CCU unavailable" : `${Number(lead.game.currentCcu).toLocaleString()} public CCU`}</p></div><a className="button button-small" href={lead.game.gameUrl} target="_blank" rel="noopener noreferrer">Open Roblox game ↗</a></div>
      {lead.game.creatorId && <p className="muted" style={{ fontSize: 12 }}>Public creator ID: {lead.game.creatorId}. Verify any Discord identity against a creator-published source before contacting.</p>}
      <form className="stack" onSubmit={(event) => void save(event)}>
        <div className="grid-2">
          <label className="field">Pipeline stage<select className="control" value={status} onChange={(event) => setStatus(event.target.value)}>{stages.map((stage) => <option key={stage} value={stage}>{labels[stage]}</option>)}</select></label>
          <label className="field">Fit review<select className="control" value={screeningStatus} onChange={(event) => setScreeningStatus(event.target.value)}><option value="PENDING">Pending</option><option value="NEEDS_REVIEW">Needs human review</option><option value="CLEAR">Clear all checks</option></select></label>
        </div>
        <fieldset className="panel panel-pad"><legend>Game-fit checklist</legend><p className="muted" style={{ fontSize: 12 }}>Clear only after review. If any item is uncertain, choose Needs human review. A checkbox records a scout&apos;s review; it does not prove the claim.</p>
          <div className="stack">{REQUIRED_SCOUT_SCREENING_CHECKS.map((item) => <label className="checkbox-row" key={item.key}><input type="checkbox" checked={checks[item.key] === true} onChange={(event) => setChecks((value) => ({ ...value, [item.key]: event.target.checked }))} /><span>{item.label}</span></label>)}</div>
        </fieldset>
        <div className="grid-2">
          <label className="field">Creator Discord name/handle<input className="control" maxLength={100} value={creatorDiscord} onChange={(event) => setCreatorDiscord(event.target.value)} placeholder="Only if publicly shared" /></label>
          <label className="field">Creator-shared Discord URL<input className="control" type="url" value={creatorDiscordUrl} onChange={(event) => setCreatorDiscordUrl(event.target.value)} placeholder="https://discord.gg/…" /></label>
          <label className="field">Where you found this contact<input className="control" type="url" value={creatorContactSourceUrl} onChange={(event) => setCreatorContactSourceUrl(event.target.value)} placeholder="HTTPS link to creator&apos;s public page" /></label>
          <label className="field">Contact research notes<textarea className="control" rows={3} maxLength={3000} value={contactNotes} onChange={(event) => setContactNotes(event.target.value)} placeholder="Record public source and outreach context; do not add private information you do not need." /></label>
        </div>
        <fieldset className="panel panel-pad"><legend>Partnership terms · internal estimates</legend><div className="grid-2">
          <label className="field">Current offer / C/O<input className="control" maxLength={300} value={currentOffer} onChange={(event) => setCurrentOffer(event.target.value)} placeholder="e.g. studio offer and terms" /></label>
          <label className="field">Expected ownership %<input className="control" type="number" min="0" max="50" step="0.01" value={ownership} onChange={(event) => setOwnership(event.target.value)} placeholder="Usually 20–30%; up to 50% for substantial LiveOps" /></label>
          <label className="field">Eval · 100% value<input className="control" type="number" min="0" step="0.01" value={evaluation} onChange={(event) => setEvaluation(event.target.value)} placeholder="Internal estimate only" /></label>
          <label className="field">Eval currency<select className="control" value={evaluationCurrency} onChange={(event) => setEvaluationCurrency(event.target.value)}><option value="">Not set</option><option value="USD">USD</option><option value="ROBUX">Robux</option></select></label>
          <label className="field">Evaluation basis<textarea className="control" rows={2} maxLength={3000} value={evaluationBasis} onChange={(event) => setEvaluationBasis(event.target.value)} placeholder="Summarize owner-provided revenue evidence and assumptions about potential revenue." /></label>
          <label className="field">LiveOps update cadence<select className="control" value={cadence} onChange={(event) => setCadence(event.target.value)}><option value="">Not agreed</option><option value="WEEKLY">Weekly</option><option value="BIWEEKLY">Every other week</option><option value="OTHER">Other / to negotiate</option></select></label>
        </div><p className="muted" style={{ fontSize: 12 }}>Ownership and valuation are negotiable. RoScout does not calculate or guarantee an Eval from public game statistics.</p></fieldset>
        <div className="grid-2">
          <label className="field">Group chat invite URL (optional)<input className="control" type="url" value={groupChatUrl} onChange={(event) => setGroupChatUrl(event.target.value)} placeholder="Discord invite, if available" /></label>
          <div className="field"><span>Required group chat name</span><div className="page-actions"><code>{groupChatName}</code><button className="button button-small" type="button" onClick={() => void onCopy(groupChatName)}>Copy title</button></div>{lead.groupChatCreatedAt && <small className="muted">Marked created {new Date(lead.groupChatCreatedAt).toLocaleString()}</small>}</div>
        </div>
        <label className="field">Scouting notes<textarea className="control" rows={3} maxLength={5000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Keep deal notes factual and useful to the LiveOps team." /></label>
        {status === "PASS" && <label className="field">Pass reason<select className="control" required value={passReason} onChange={(event) => setPassReason(event.target.value)}><option value="">Choose a reason</option>{["ALREADY_IN_CONTACT", "DUPLICATE_SUBMISSION", "TICKET_CLOSED", "TICKET_REMOVED", "INELIGIBLE", "NO_RESPONSE", "OTHER"].map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>}
        {status === "SUBMITTED" && <label className="checkbox-row"><input type="checkbox" checked={handoffConfirmed} onChange={(event) => setHandoffConfirmed(event.target.checked)} /><span>I shared the game link and all required screenshots in the interested creator&apos;s RADON group chat.</span></label>}
        <label className="field">Reason for this update<input className="control" required minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <div className="page-actions"><button className="button button-primary" disabled={busy || reason.trim().length < 5}>{busy ? "Saving…" : "Save scout record"}</button>{lead.submittedAt && <span className="muted">Packet submitted {new Date(lead.submittedAt).toLocaleString()}</span>}</div>
        {(error || message) && <p className={`form-message ${error ? "error-text" : "success-text"}`} role="status">{error || message}</p>}
      </form>
    </article>

    <section className="panel panel-pad"><div className="page-actions" style={{ justifyContent: "space-between" }}><div><div className="eyebrow">CREATOR-PROVIDED ANALYTICS</div><h2 style={{ margin: "5px 0", fontSize: 19 }}>Evidence packet · {uploadedKinds.size}/{REQUIRED_SCOUT_EVIDENCE.length} required sections</h2></div><span className="status-pill">PRIVATE</span></div>
      <p className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>Screenshots are stored privately. The uploader must confirm creator permission, currentness, and readability. Multiple snapshots are allowed for sections with several available views. Upload PNG, JPEG, or WebP, up to 10 MB each.</p>
      <label className="checkbox-row"><input type="checkbox" checked={creatorPermission} onChange={(event) => setCreatorPermission(event.target.checked)} /><span>I confirm the creator authorized these Creator Dashboard screenshots to be stored and shared for this LiveOps review.</span></label>
      <div className="stack" style={{ marginTop: 12 }}>{REQUIRED_SCOUT_EVIDENCE.map((item) => <EvidenceUploader key={item.kind} leadId={lead.id} kind={item.kind} label={item.label} help={item.help} evidence={lead.evidence.filter((row) => row.kind === item.kind)} reason={reason} creatorPermission={creatorPermission} onUploaded={onSaved} disabled={["SUBMITTED", "UNDER_REVIEW", "LIVEOPS_ACTIVE", "PASS"].includes(lead.status)} />)}</div>
      <div className="notice" style={{ marginTop: 12 }}>The screenshots are not public Roblox data. Do not upload them without the creator&apos;s permission. Unclear, incomplete, or stale evidence blocks submission and needs a refreshed upload.</div>
    </section>
  </div>;
}

function EvidenceUploader({ leadId, kind, label, help, evidence, reason, creatorPermission, onUploaded, disabled }: { leadId: string; kind: string; label: string; help: string; evidence: ScoutEvidence[]; reason: string; creatorPermission: boolean; onUploaded: () => Promise<void>; disabled: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [capturedDate, setCapturedDate] = useState(new Date().toISOString().slice(0, 10));
  const [readable, setReadable] = useState(false);
  const [current, setCurrent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!file) return;
    setBusy(true); setError("");
    try {
      const form = new FormData();
      form.set("file", file); form.set("kind", kind);
      form.set("screenshotTakenAt", new Date(`${capturedDate}T12:00:00.000Z`).toISOString());
      form.set("readableConfirmed", String(readable)); form.set("currentConfirmed", String(current));
      form.set("consentConfirmed", String(creatorPermission)); form.set("reason", reason);
      await requestJson(`/api/v1/scouting/${leadId}/evidence`, { method: "POST", body: form });
      setFile(null); setReadable(false); setCurrent(false); await onUploaded();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Screenshot upload failed."); }
    finally { setBusy(false); }
  }

  const ready = evidence.filter((item) => item.mediaObject?.status === "READY" && item.readableConfirmed && item.currentConfirmed && item.consentConfirmed);
  return <article className="panel panel-pad"><div className="page-actions" style={{ justifyContent: "space-between" }}><div><strong>{label}</strong><p className="muted" style={{ margin: "4px 0", fontSize: 12 }}>{help}</p></div><span className={`status-pill${ready.length ? " status-running" : ""}`}>{ready.length ? `${ready.length} uploaded` : "Missing"}</span></div>
    {evidence.map((item) => item.mediaObjectId && <div className="data-row" key={item.id}><span>Captured {new Date(item.screenshotTakenAt).toLocaleDateString()} · {Math.round((item.mediaObject?.bytes ?? 0) / 1024)} KB</span><a href={`/api/v1/media/${item.mediaObjectId}`} target="_blank" rel="noopener noreferrer">Open private screenshot ↗</a></div>)}
    {!disabled && <form onSubmit={(event) => void upload(event)} className="stack" style={{ marginTop: 8 }}><label className="field">Add screenshot<input className="control" type="file" accept="image/png,image/jpeg,image/webp" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label><div className="grid-2"><label className="field">Capture date<input className="control" type="date" required max={new Date().toISOString().slice(0, 10)} value={capturedDate} onChange={(event) => setCapturedDate(event.target.value)} /></label><div className="stack"><label className="checkbox-row"><input type="checkbox" checked={readable} onChange={(event) => setReadable(event.target.checked)} /><span>I checked that the full page and values are readable.</span></label><label className="checkbox-row"><input type="checkbox" checked={current} onChange={(event) => setCurrent(event.target.checked)} /><span>This screenshot is current for this review.</span></label></div></div><button className="button button-small" disabled={busy || !file || !readable || !current || !creatorPermission || reason.trim().length < 5}>{busy ? "Uploading…" : "Upload private screenshot"}</button>{error && <p className="form-message error-text" role="status">{error}</p>}</form>}
  </article>;
}
