"use client";

import { useState } from "react";

export function StepUpPanel({ onVerified }: { onVerified: () => void }) {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/v1/admin/step-up", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Authenticator verification failed.");
      setCode(""); onVerified();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Authenticator verification failed."); }
    finally { setBusy(false); }
  }
  return <section className="panel panel-pad" style={{ maxWidth: 520, margin: "30px auto" }}><div className="eyebrow">PRIVILEGED ACTION CHECK</div><h2 style={{ margin: "8px 0" }}>Verify with your authenticator</h2><p className="muted" style={{ lineHeight: 1.55 }}>A successful code authorizes privileged changes for ten minutes in this session. The code is not stored.</p><form className="stack" onSubmit={submit}><label className="field">Six-digit authenticator code<input className="control" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label><button className="button button-primary" disabled={busy}>{busy ? "Verifying…" : "Verify code"}</button></form><p className="form-message error-text" role="status">{message}</p></section>;
}
