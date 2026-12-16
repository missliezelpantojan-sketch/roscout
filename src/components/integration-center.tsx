"use client";

import { useEffect, useState } from "react";
import { StepUpPanel } from "@/components/step-up-panel";

type Provider = { provider: string; configured: boolean; configuredFrom: string; status: string; lastTestAt: string | null; lastSuccessAt: string | null; lastError: string | null; config: Record<string, unknown>; usage: unknown; rateLimitState: unknown };
const labels: Record<string, string> = { resend: "Transactional email · Resend", openai: "AI analysis · OpenAI", discord: "Notifications · Discord", "roblox-open-cloud": "Roblox Open Cloud" };

export function IntegrationCenter() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [models, setModels] = useState<Record<string, string>>({});
  const [from, setFrom] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [steppedUp, setSteppedUp] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/v1/integrations", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Integration settings unavailable.");
      setProviders(body.data);
      setModels(Object.fromEntries(body.data.map((item: Provider) => [item.provider, item.config.model ?? ""])));
      setFrom(Object.fromEntries(body.data.map((item: Provider) => [item.provider, item.config.from ?? ""])));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Integration settings unavailable."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function mutate(provider: string, action: "save" | "rotate" | "test" | "disconnect") {
    setMessages((current) => ({ ...current, [provider]: "" }));
    const body: Record<string, unknown> = { provider, action, reason };
    if (action === "save" || action === "rotate") {
      body.secret = secrets[provider];
      if (provider === "openai") body.model = models[provider];
      if (provider === "resend") body.from = from[provider];
    }
    try {
      const response = await fetch("/api/v1/integrations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Integration action failed.");
      setMessages((current) => ({ ...current, [provider]: result.message ?? `${action} complete: ${result.status}.` }));
      if (action === "save" || action === "rotate" || action === "disconnect") setSecrets((current) => ({ ...current, [provider]: "" }));
      await load();
    } catch (cause) { setMessages((current) => ({ ...current, [provider]: cause instanceof Error ? cause.message : "Integration action failed." })); }
  }
  if (loading) return <section className="panel empty-state"><p>Loading provider status…</p></section>;
  if (error) return <section className="panel empty-state"><h2>Integration settings unavailable</h2><p className="error-text">{error}</p><button className="button" onClick={() => void load()}>Retry</button></section>;
  return <>
    <section className="notice" style={{ marginBottom: 16 }}>Provider credentials are encrypted before storage and never returned to this page. Open Cloud testing needs a resource scope. Experimental Roblox search has its own source-policy review gate.</section>
    <label className="field" style={{ maxWidth: 720, marginBottom: 18 }}>Reason for provider configuration changes<input className="control" minLength={8} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required for the audit record" /></label>
    {!steppedUp && <StepUpPanel onVerified={() => setSteppedUp(true)} />}
    <div className="grid-2">{providers.map((provider) => <article className="panel panel-pad" key={provider.provider}>
      <div className="page-head" style={{ marginBottom: 12, alignItems: "center" }}><div><h2 style={{ fontSize: 16, margin: "0 0 5px" }}>{labels[provider.provider] ?? provider.provider}</h2><p style={{ fontSize: 11 }}>{provider.configured ? `Credential configured via ${provider.configuredFrom}.` : "No credential configured."}</p></div><span className={`status-pill ${provider.status === "CONNECTED" ? "status-running" : ["ERROR", "NEEDS_REAUTH", "PERMISSION_MISSING"].includes(provider.status) ? "status-degraded" : ""}`}>{provider.status.replaceAll("_", " ")}</span></div>
      {(provider.provider === "resend" || provider.provider === "openai" || provider.provider === "discord" || provider.provider === "roblox-open-cloud") && <label className="field">{provider.provider === "discord" ? "Discord webhook URL" : provider.provider === "openai" ? "OpenAI API key" : provider.provider === "roblox-open-cloud" ? "Roblox Open Cloud API key" : "Resend API key"}<input className="control" type="password" autoComplete="new-password" value={secrets[provider.provider] ?? ""} onChange={(event) => setSecrets((current) => ({ ...current, [provider.provider]: event.target.value }))} placeholder="Stored encrypted; value is never shown again" /></label>}
      {provider.provider === "openai" && <label className="field" style={{ marginTop: 10 }}>Model<input className="control" value={models.openai ?? ""} onChange={(event) => setModels((current) => ({ ...current, openai: event.target.value }))} placeholder="Enter a model available to your API key" /></label>}
      {provider.provider === "resend" && <label className="field" style={{ marginTop: 10 }}>Verified sender address<input className="control" value={from.resend ?? ""} onChange={(event) => setFrom((current) => ({ ...current, resend: event.target.value }))} placeholder="RoScout <verify@example.com>" /></label>}
      {provider.provider === "roblox-open-cloud" && <p className="muted" style={{ fontSize: 11, lineHeight: 1.5 }}>Add a least-privilege key only after the owner selects the target resource and scope. The current read-only test intentionally requires that resource context.</p>}
      <div className="page-actions" style={{ marginTop: 12 }}><button className="button button-small button-primary" disabled={!steppedUp || !reason.trim() || !secrets[provider.provider]} onClick={() => void mutate(provider.provider, provider.configured ? "rotate" : "save")}>{provider.configured ? "Rotate credential" : "Save credential"}</button><button className="button button-small" disabled={!steppedUp || !reason.trim() || !provider.configured} onClick={() => void mutate(provider.provider, "test")}>Test connection</button><button className="button button-small button-danger" disabled={!steppedUp || !reason.trim() || !provider.configuredFrom.includes("database")} onClick={() => void mutate(provider.provider, "disconnect")}>Disconnect</button></div>
      {provider.lastTestAt && <p className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Last tested: {new Date(provider.lastTestAt).toLocaleString()} · last success: {provider.lastSuccessAt ? new Date(provider.lastSuccessAt).toLocaleString() : "never"}</p>}
      {provider.lastError && <p className="error-text" style={{ fontSize: 11 }}>Last provider error: {provider.lastError}</p>}
      {Boolean(provider.usage) && <details style={{ color: "#9aa4b6", fontSize: 11 }}><summary>Usage record</summary><pre style={{ whiteSpace: "pre-wrap" }}>{String(JSON.stringify(provider.usage, null, 2))}</pre></details>}
      {messages[provider.provider] && <p className="form-message" role="status">{messages[provider.provider]}</p>}
    </article>)}</div>
  </>;
}
