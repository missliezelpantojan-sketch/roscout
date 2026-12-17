"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Me = { user: { id: string; name: string; email: string; username: string | null; image: string | null; emailVerified: boolean; twoFactorEnabled: boolean; status: string; createdAt: string; roles: string[] }; loginEvents: Array<{ success: boolean; ipHash: string | null; userAgent: string | null; riskFlags: unknown; createdAt: string }>; watchlistCount: number; unreadNotifications: number };
type Session = { id: string; createdAt: string; updatedAt: string; expiresAt: string; ipAddress: string | null; userAgent: string | null; current: boolean };
type Policy = { id: string; type: string; title: string; version: string; status: string; accepted: boolean; acceptedAt?: string };

export function SettingsView() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [name, setName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [avatarMessage, setAvatarMessage] = useState("");
  const [totpUri, setTotpUri] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [onlyWithDiscord, setOnlyWithDiscord] = useState(false);
  const [minCcu, setMinCcu] = useState("100");
  const [maxCcu, setMaxCcu] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [meResponse, sessionsResponse, policyResponse] = await Promise.all([fetch("/api/v1/me", { cache: "no-store" }), fetch("/api/v1/account/sessions", { cache: "no-store" }), fetch("/api/v1/policies", { cache: "no-store" })]);
      const meBody = await meResponse.json();
      if (!meResponse.ok) throw new Error(meBody.error ?? "Sign in to manage settings.");
      const sessionBody = await sessionsResponse.json();
      const policyBody = await policyResponse.json();
      setMe(meBody); setName(meBody.user.name); setSessions(sessionBody.data ?? []); setPolicies(policyBody.data ?? []); setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load settings."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOnlyWithDiscord(localStorage.getItem("roscout.onlyWithDiscord") === "true");
      setMinCcu(localStorage.getItem("roscout.minCcu") ?? "100");
      setMaxCcu(localStorage.getItem("roscout.maxCcu") ?? "");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/v1/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    const body = await response.json(); setMessage(response.ok ? "Profile updated." : body.error ?? "Could not update profile."); await load();
  }
  async function uploadAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setAvatarMessage("");
    const form = new FormData(); form.set("image", file);
    const response = await fetch("/api/v1/account/avatar", { method: "POST", body: form });
    const body = await response.json();
    if (!response.ok) { setAvatarMessage(body.error ?? "Could not save profile image."); return; }
    setAvatarMessage("Profile image updated."); await load();
  }
  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (result.error) throw new Error(result.error.message ?? "Password change failed.");
      setCurrentPassword(""); setNewPassword(""); setMessage("Password updated. Other sessions were revoked."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Password change failed."); }
  }
  async function startMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const result = await authClient.twoFactor.enable({ password: mfaPassword, method: "totp" });
      if (result.error) throw new Error(result.error.message ?? "Could not start authenticator setup.");
      if (result.data.method !== "totp") throw new Error("The authenticator setup did not return a TOTP enrollment.");
      setTotpUri(result.data.totpURI); setBackupCodes(result.data.backupCodes ?? []); setMfaPassword(""); setMessage("Authenticator setup started. Save the backup codes and verify one TOTP code.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not start authenticator setup."); }
  }
  async function confirmMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: mfaCode });
      if (result.error) throw new Error(result.error.message ?? "Authenticator code was not accepted.");
      setMfaCode(""); setTotpUri(""); setBackupCodes([]); setMessage("Authenticator MFA is enabled."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Authenticator code was not accepted."); }
  }
  async function regenerateBackupCodes(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const result = await authClient.twoFactor.generateBackupCodes({ password: mfaPassword });
      if (result.error) throw new Error(result.error.message ?? "Could not regenerate backup codes.");
      setBackupCodes(result.data.backupCodes); setMfaPassword(""); setMessage("New backup codes generated. Store them securely; previous codes no longer work.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not regenerate backup codes."); }
  }
  async function disableMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const result = await authClient.twoFactor.disable({ password: mfaPassword });
      if (result.error) throw new Error(result.error.message ?? "Could not disable MFA.");
      setMfaPassword(""); setMessage("Authenticator MFA disabled."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not disable MFA."); }
  }
  async function revokeSessions() {
    const response = await fetch("/api/v1/account/sessions", { method: "DELETE" });
    const body = await response.json(); setMessage(response.ok ? body.message : body.error ?? "Could not revoke sessions.");
    if (response.ok) await authClient.signOut();
  }
  async function deleteAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    const response = await fetch("/api/v1/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirmationEmail: deleteEmail, password: deletePassword }) });
    const body = await response.json();
    if (!response.ok) { setMessage(body.error ?? "Could not delete account."); return; }
    await authClient.signOut(); router.push("/"); router.refresh();
  }
  async function acceptPolicy(policyId: string) {
    const response = await fetch("/api/v1/policies/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ policyId }) });
    const body = await response.json(); setMessage(response.ok ? "Policy acceptance recorded." : body.error ?? "Could not record acceptance."); await load();
  }

  if (loading) return <section className="panel empty-state"><p>Loading account settings…</p></section>;
  if (!me) return <section className="panel empty-state"><h2>Sign in to manage settings</h2><p>{message}</p><Link className="button button-primary" href="/sign-in">Sign in</Link></section>;
  const owner = me.user.roles.includes("OWNER");
  return <div className="stack">
    {message && <p className="form-message" role="status">{message}</p>}
    <section className="grid-2">
      <article className="panel panel-pad"><div className="eyebrow">PROFILE</div><div className="page-actions" style={{ marginTop: 12, alignItems: "center" }}>{me.user.image ? <Image src={me.user.image} width={64} height={64} unoptimized alt="Your profile image" style={{ borderRadius: "50%", objectFit: "cover" }} /> : <div className="brand-mark" aria-hidden="true">{me.user.name.slice(0, 1).toUpperCase()}</div>}<label className="field">Profile image · PNG, JPEG, or WebP, up to 3 MB<input className="control" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void uploadAvatar(event)} /></label></div>{avatarMessage && <p className="form-message" role="status">{avatarMessage}</p>}<form className="stack" onSubmit={saveProfile} style={{ marginTop: 12 }}><label className="field">Display name<input className="control" required minLength={1} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label><label className="field">Username<input className="control" value={me.user.username ?? ""} disabled /></label><label className="field">Email<input className="control" value={me.user.email} disabled /></label><button className="button button-primary">Save profile</button></form><div className="data-row"><span>Email verification</span><strong>{me.user.emailVerified ? "Verified" : "Pending"}</strong></div><div className="data-row"><span>Account role</span><strong>{me.user.roles.join(", ") || "MEMBER"}</strong></div></article>
      <article className="panel panel-pad"><div className="eyebrow">AUTHENTICATOR MFA</div><div className="data-row"><span>Enrollment</span><strong>{me.user.twoFactorEnabled ? "Enabled" : "Not enabled"}</strong></div>{!me.user.twoFactorEnabled && !totpUri && <form className="stack" onSubmit={startMfa} style={{ marginTop: 12 }}><label className="field">Current password<input className="control" type="password" minLength={12} required value={mfaPassword} onChange={(event) => setMfaPassword(event.target.value)} /></label><button className="button button-primary">Set up authenticator</button></form>}{totpUri && <><p className="muted" style={{ lineHeight: 1.5 }}>Add this account manually in your authenticator app using the secret below.</p><div className="notice" style={{ overflowWrap: "anywhere" }}><strong>Authenticator URI</strong><br /><code style={{ fontSize: 10 }}>{totpUri}</code></div><p className="muted">Backup codes are shown once here. Store them in a password manager.</p><pre className="panel panel-pad" style={{ whiteSpace: "pre-wrap", color: "#b9c6ff" }}>{backupCodes.join("\n")}</pre><form className="stack" onSubmit={confirmMfa}><label className="field">Six-digit authenticator code<input className="control" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label><button className="button button-primary">Verify and enable MFA</button></form></>}{me.user.twoFactorEnabled && <form className="stack" onSubmit={regenerateBackupCodes} style={{ marginTop: 12 }}><label className="field">Current password<input className="control" type="password" minLength={12} required value={mfaPassword} onChange={(event) => setMfaPassword(event.target.value)} /></label><button className="button">Regenerate backup codes</button></form>}{me.user.twoFactorEnabled && !owner && <form className="stack" onSubmit={disableMfa} style={{ marginTop: 12 }}><label className="field">Current password<input className="control" type="password" minLength={12} required value={mfaPassword} onChange={(event) => setMfaPassword(event.target.value)} /></label><button className="button button-danger">Disable MFA</button></form>}{owner && <p className="muted" style={{ fontSize: 11 }}>The platform owner cannot disable MFA through self-service.</p>}</article>
    </section>
    <section className="grid-2">
      <article className="panel panel-pad"><div className="eyebrow">CHANGE PASSWORD</div><form className="stack" onSubmit={changePassword} style={{ marginTop: 12 }}><label className="field">Current password<input className="control" type="password" minLength={12} required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label><label className="field">New password<input className="control" type="password" minLength={12} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label><button className="button button-primary">Update password</button></form></article>
      <article className="panel panel-pad"><div className="eyebrow">SESSIONS</div>{sessions.map((session) => <div key={session.id} className="data-row"><span>{session.current ? "Current session" : "Other session"}<br /><small>{session.userAgent?.slice(0, 100) ?? "Browser unavailable"}</small></span><strong>{new Date(session.updatedAt).toLocaleString()}</strong></div>)}<button className="button button-danger" style={{ marginTop: 10 }} onClick={() => void revokeSessions()}>Log out all devices</button></article>
    </section>
    <section className="grid-2">
      <article className="panel panel-pad"><div className="eyebrow">LOGIN HISTORY</div>{me.loginEvents.length ? me.loginEvents.map((event, index) => <div className="data-row" key={index}><span className={event.success ? "success-text" : "error-text"}>{event.success ? "Successful" : "Failed"}<br /><small>{event.userAgent?.slice(0, 100) ?? "Browser unavailable"}</small></span><strong>{new Date(event.createdAt).toLocaleString()}</strong></div>) : <p className="muted">No recorded sign-in events.</p>}<p className="muted" style={{ fontSize: 11 }}>IP addresses are stored as keyed hashes in RoScout login history.</p></article>
      <article className="panel panel-pad"><div className="eyebrow">POLICY VERSIONS</div>{policies.map((policy) => <div key={policy.id} className="data-row"><span>{policy.title} · {policy.version}<br /><small>{policy.status}</small></span><div className="page-actions"><Link className="button button-small" href={`/policies/${({ COOKIE: "cookies", SELLER_TERMS: "seller", LISTING_RULES: "listings", COMMUNITY_RULES: "community" } as Record<string, string>)[policy.type] ?? policy.type.toLowerCase()}`}>Review</Link>{!policy.accepted && <button className="button button-small" onClick={() => void acceptPolicy(policy.id)}>Accept</button>}</div></div>)}</article>
    </section>
    <section className="panel panel-pad"><div className="eyebrow">DELETE ACCOUNT</div><p className="muted" style={{ lineHeight: 1.6 }}>This soft-deletes the account, revokes sessions, removes account-scoped saved data, and anonymizes the login identity. Audit records remain for security history.</p><form className="grid-2" onSubmit={deleteAccount}><label className="field">Enter account email<input className="control" type="email" required value={deleteEmail} onChange={(event) => setDeleteEmail(event.target.value)} /></label><label className="field">Current password<input className="control" type="password" required value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} /></label><button className="button button-danger" style={{ width: "fit-content" }}>Delete account</button></form></section>
    <section className="panel panel-pad"><div className="eyebrow">SERVICE SETTINGS</div><p className="muted">Provider configuration and connection status are owner-only.</p><Link className="button" href="/integrations">Open Integration Center</Link></section>
    <section className="panel panel-pad"><div className="eyebrow">DISCOVERY PREFERENCES</div><h2 style={{ margin: "9px 0", fontSize: 18 }}>Game feed filters</h2><p className="muted">These preferences apply to Discover on this browser. Turning off the Discord filter restores matching games without a known creator Discord.</p><div className="stack" style={{ maxWidth: 420 }}><label className="field" style={{ display: "flex", alignItems: "center", gap: 9 }}><input type="checkbox" checked={onlyWithDiscord} onChange={(event) => { const value = event.target.checked; setOnlyWithDiscord(value); localStorage.setItem("roscout.onlyWithDiscord", String(value)); }} /> Only show games with a creator Discord link</label><label className="field">Minimum concurrent players<input className="control" type="number" min="0" step="1" value={minCcu} onChange={(event) => { setMinCcu(event.target.value); localStorage.setItem("roscout.minCcu", event.target.value); }} /></label><label className="field">Maximum concurrent players<input className="control" type="number" min="0" step="1" placeholder="No limit" value={maxCcu} onChange={(event) => { setMaxCcu(event.target.value); localStorage.setItem("roscout.maxCcu", event.target.value); }} /></label></div></section>
  </div>;
}
