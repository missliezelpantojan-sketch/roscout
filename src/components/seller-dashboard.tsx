"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Verification = { id: string; status: string; claimUniverseId: string | null; reason: string | null; botOutcome: string | null; evidence: Array<{ id: string; evidenceType: string; sourceUrl: string | null; description: string | null; createdAt: string; botResult: unknown }> };
type Listing = { id: string; title: string; description: string; askingTerms: string | null; status: string; rejectionReason: string | null; game: { id: string; title: string; thumbnailUrl: string | null; gameUrl: string } };
type SellerData = { profile: { id: string; status: string; robloxUsername: string | null; verifiedAt: string | null; expiresAt: string | null; verifications: Verification[]; listings: Listing[] } | null; claimGame: { id: string; title: string; thumbnailUrl: string | null; gameUrl: string; eligibility: string } | null; accountVerified: boolean; username: string | null };

export function SellerDashboard() {
  const [data, setData] = useState<SellerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [emailConsent, setEmailConsent] = useState(false);
  const [gameConsent, setGameConsent] = useState(false);
  const [robloxUsername, setRobloxUsername] = useState("");
  const [universeId, setUniverseId] = useState("");
  const [challenge, setChallenge] = useState("");
  const [challengeVerificationId, setChallengeVerificationId] = useState("");
  const [evidenceVerificationId, setEvidenceVerificationId] = useState("");
  const [evidenceText, setEvidenceText] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [listingTitle, setListingTitle] = useState("");
  const [listingDescription, setListingDescription] = useState("");
  const [listingTerms, setListingTerms] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [profileResponse, listingResponse] = await Promise.all([fetch("/api/v1/seller", { cache: "no-store" }), fetch("/api/v1/seller/listings", { cache: "no-store" })]);
      const profileBody = await profileResponse.json();
      if (!profileResponse.ok) throw new Error(profileBody.error ?? "Sign in to continue.");
      const listingBody = listingResponse.ok ? await listingResponse.json() : { data: [] };
      const current: SellerData = profileBody;
      if (current.profile) current.profile.listings = listingBody.data;
      setData(current);
      const active = current.profile?.verifications.find((item) => item.status === "PENDING");
      if (active) {
        setChallengeVerificationId(active.id);
        setEvidenceVerificationId(active.id);
        setChallenge(sessionStorage.getItem(`rosc-seller-challenge:${active.id}`) ?? "");
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load seller information."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  async function submitVerification(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const response = await fetch("/api/v1/seller", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ robloxUsername, universeId, consentUserLookup: emailConsent, consentGameMetadata: gameConsent }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not submit verification.");
      setMessage(body.instructions);
      if (body.challenge && body.verification?.id) {
        setChallenge(body.challenge); setChallengeVerificationId(body.verification.id); setEvidenceVerificationId(body.verification.id);
        sessionStorage.setItem(`rosc-seller-challenge:${body.verification.id}`, body.challenge);
      }
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not submit verification."); }
  }

  async function checkChallenge(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const response = await fetch("/api/v1/seller/verification/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verificationId: challengeVerificationId, challenge }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not check the challenge.");
      sessionStorage.removeItem(`rosc-seller-challenge:${challengeVerificationId}`);
      setChallenge(""); setMessage(body.message ?? "Verification evidence checked."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not check the challenge."); }
  }

  async function renewChallenge(verificationId: string) {
    const response = await fetch("/api/v1/seller/verification/rotate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verificationId }) });
    const body = await response.json();
    if (!response.ok) { setMessage(body.error ?? "Could not renew the challenge."); return; }
    setChallenge(body.challenge); setChallengeVerificationId(verificationId); setMessage(body.instructions);
    sessionStorage.setItem(`rosc-seller-challenge:${verificationId}`, body.challenge);
  }

  async function submitEvidence(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const response = await fetch("/api/v1/seller/evidence", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verificationId: evidenceVerificationId, description: evidenceText, sourceUrl: evidenceUrl || undefined }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error ?? "Could not add evidence.");
      setMessage(body.message); setEvidenceText(""); setEvidenceUrl(""); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not add evidence."); }
  }

  async function createListing(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    if (!data?.claimGame) { setMessage("There is no game attached to the seller profile."); return; }
    try {
      const response = await fetch("/api/v1/seller/listings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gameId: data.claimGame.id, title: listingTitle, description: listingDescription, askingTerms: listingTerms || undefined }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error ?? "Could not create listing.");
      setListingTitle(""); setListingDescription(""); setListingTerms(""); setMessage("Draft listing created."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create listing."); }
  }

  async function submitListing(listing: Listing) {
    const response = await fetch(`/api/v1/seller/listings/${listing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "submit" }) });
    const body = await response.json(); setMessage(response.ok ? "Listing submitted for moderation." : body.error ?? "Could not submit listing."); await load();
  }
  async function archiveListing(listing: Listing) {
    const response = await fetch(`/api/v1/seller/listings/${listing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "archive" }) });
    const body = await response.json(); setMessage(response.ok ? "Listing archived." : body.error ?? "Could not archive listing."); await load();
  }

  if (loading) return <section className="panel empty-state"><p>Loading seller status…</p></section>;
  if (message.includes("Sign in")) return <section className="panel empty-state"><h2>Sign in to seller tools</h2><p>{message}</p><Link className="button button-primary" href="/sign-in">Sign in</Link></section>;
  if (!data) return <section className="panel empty-state"><p className="error-text">{message || "Seller data unavailable."}</p></section>;
  const profile = data.profile;
  const openVerification = profile?.verifications.find((item) => ["PENDING", "ADDITIONAL_EVIDENCE_REQUIRED", "UNDER_REVIEW"].includes(item.status));

  return <div className="stack">
    {!data.accountVerified && <div className="notice">Verify your RoScout email before requesting seller review.</div>}
    <section className="panel panel-pad"><div className="page-head" style={{ marginBottom: 12, alignItems: "center" }}><div><div className="eyebrow">SELLER PROFILE</div><h2 style={{ fontSize: 18, margin: "6px 0" }}>{profile?.robloxUsername ? `@${profile.robloxUsername}` : "Not started"}</h2><p>Status: {profile?.status.replaceAll("_", " ") ?? "NOT STARTED"}{profile?.expiresAt ? ` · expires ${new Date(profile.expiresAt).toLocaleDateString()}` : ""}</p></div><span className={`status-pill${profile?.status === "VERIFIED" ? " status-running" : " status-degraded"}`}>{profile?.status ?? "NOT STARTED"}</span></div><p className="muted" style={{ lineHeight: 1.6 }}>Seller review separates RoScout email verification, Roblox identity lookup, control signals for a specific experience, and human seller eligibility review. No bot can verify legal ownership or guarantee transfer authority.</p></section>
    {openVerification && <section className="panel panel-pad"><div className="eyebrow">OPEN VERIFICATION · {openVerification.status.replaceAll("_", " ")}</div><p style={{ lineHeight: 1.6 }}>{openVerification.reason}</p>{openVerification.evidence.map((item) => <div key={item.id} className="data-row"><span>{item.evidenceType.replaceAll("_", " ")}</span><strong>{item.description}{item.sourceUrl && <> · <a href={item.sourceUrl} style={{ color: "#a9b8ff" }} target="_blank" rel="noopener noreferrer">source ↗</a></>}</strong></div>)}
      {openVerification.status === "PENDING" && <><form className="stack" onSubmit={checkChallenge} style={{ marginTop: 14 }}><label className="field">One-time challenge token<input className="control" required value={challenge} onChange={(event) => setChallenge(event.target.value)} placeholder="rosc-verify:…" /></label><button className="button button-primary" disabled={!challenge}>Check public challenge</button></form><button className="button button-small" style={{ marginTop: 10 }} onClick={() => void renewChallenge(openVerification.id)}>Renew or recover challenge</button></>}
      <form className="stack" onSubmit={submitEvidence} style={{ marginTop: 16 }}><label className="field">Additional evidence for human review<textarea className="control" rows={3} minLength={20} maxLength={1000} required value={evidenceText} onChange={(event) => setEvidenceText(event.target.value)} placeholder="Explain your relationship to this experience and the evidence you can provide." /></label><label className="field">Supporting HTTPS link (optional)<input className="control" type="url" value={evidenceUrl} onChange={(event) => setEvidenceUrl(event.target.value)} /></label><button className="button" type="submit">Add evidence for review</button></form>
    </section>}
    <section className="panel panel-pad"><div className="eyebrow">REQUEST SELLER CONTROL REVIEW</div><p className="muted" style={{ lineHeight: 1.6 }}>A Roblox username by itself does not establish authority. For individual creators, a one-time challenge must appear in the selected experience description. Group ownership or unclear creator relationships go to human review.</p><form className="stack" onSubmit={submitVerification}><label className="field">Roblox username<input className="control" minLength={3} maxLength={30} pattern="[A-Za-z0-9_]+" required value={robloxUsername} onChange={(event) => setRobloxUsername(event.target.value)} /></label><label className="field">Roblox universe ID<input className="control" inputMode="numeric" pattern="[0-9]{1,20}" required value={universeId} onChange={(event) => setUniverseId(event.target.value.replace(/\D/g, "").slice(0, 20))} /></label><label className="checkbox-row"><input type="checkbox" checked={emailConsent} onChange={(event) => setEmailConsent(event.target.checked)} /><span>I authorize RoScout to look up this username through the documented Roblox public username endpoint for this verification request. The endpoint is marked experimental.</span></label><label className="checkbox-row"><input type="checkbox" checked={gameConsent} onChange={(event) => setGameConsent(event.target.checked)} /><span>I authorize RoScout to request public metadata for this specific experience that I am claiming to control, for this seller verification request.</span></label><button className="button button-primary" disabled={!data.accountVerified || !emailConsent || !gameConsent}>Submit seller verification</button></form></section>
    {profile?.status === "VERIFIED" && data.claimGame && <section className="panel panel-pad"><div className="eyebrow">NEW LISTING DRAFT</div><div style={{ display: "flex", gap: 13, alignItems: "center", margin: "10px 0" }}>{data.claimGame.thumbnailUrl && <div style={{ position: "relative", width: 120, height: 68, overflow: "hidden", borderRadius: 7 }}><Image src={data.claimGame.thumbnailUrl} alt={`Original thumbnail for ${data.claimGame.title}`} fill sizes="120px" unoptimized /></div>}<div><strong>{data.claimGame.title}</strong><p className="muted" style={{ margin: "4px 0 0", fontSize: 11 }}>Listing is a seller post. RoScout does not handle payments or ownership transfers.</p></div></div><form className="stack" onSubmit={createListing}><label className="field">Listing title<input className="control" minLength={5} maxLength={100} required value={listingTitle} onChange={(event) => setListingTitle(event.target.value)} /></label><label className="field">Description<textarea className="control" minLength={30} maxLength={4000} rows={4} required value={listingDescription} onChange={(event) => setListingDescription(event.target.value)} /></label><label className="field">Asking terms (optional, no payment handled here)<textarea className="control" maxLength={1000} rows={2} value={listingTerms} onChange={(event) => setListingTerms(event.target.value)} /></label><button className="button button-primary">Create draft</button></form></section>}
    {profile?.listings && profile.listings.length > 0 && <section className="panel panel-pad"><div className="eyebrow">YOUR LISTINGS</div>{profile.listings.map((listing) => <article key={listing.id} className="data-row"><div><strong>{listing.title}</strong><p className="muted" style={{ margin: "4px 0" }}>{listing.game.title} · {listing.status}{listing.rejectionReason ? ` · ${listing.rejectionReason}` : ""}</p><p style={{ color: "#b8c0cc", lineHeight: 1.5 }}>{listing.description}</p></div><div className="page-actions">{["DRAFT", "REJECTED"].includes(listing.status) && <button className="button button-small button-primary" onClick={() => void submitListing(listing)}>Submit for review</button>}{["DRAFT", "REJECTED", "PUBLISHED"].includes(listing.status) && <button className="button button-small" onClick={() => void archiveListing(listing)}>Archive</button>}</div></article>)}</section>}
    {message && <p className="form-message" role="status">{message}</p>}
  </div>;
}
