"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

type Listing = { id: string; title: string; description: string; askingTerms: string | null; createdAt: string; game: { id: string; title: string; creatorName: string | null; thumbnailUrl: string | null; gameUrl: string; currentCcu: string | null; totalVisits: string | null; favorites: string | null }; sellerProfile: { robloxUsername: string | null; verifiedAt: string | null; expiresAt: string | null } };
export function MarketplaceView() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reportId, setReportId] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => { void fetch("/api/v1/marketplace", { cache: "no-store" }).then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error ?? "Marketplace is unavailable."); setListings(body.data); }).catch((cause) => setError(cause instanceof Error ? cause.message : "Marketplace is unavailable.")).finally(() => setLoading(false)); }, []);
  async function report() {
    const response = await fetch("/api/v1/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType: "listing", targetId: reportId, reason: reportReason, details: reportDetails }) });
    const body = await response.json();
    setMessage(response.ok ? "Report submitted to moderation." : body.error ?? "Sign in to submit a report.");
    if (response.ok) { setReportId(""); setReportReason(""); setReportDetails(""); }
  }
  if (loading) return <section className="panel empty-state"><p>Loading reviewed listings…</p></section>;
  if (error) return <section className="panel empty-state"><h2>Marketplace unavailable</h2><p className="error-text">{error}</p></section>;
  if (!listings.length) return <section className="panel empty-state"><h2>No active seller listings</h2><p>Only listings approved by a moderator from currently verified sellers appear here. RoScout does not process payments or transfers.</p><Link className="button" href="/seller">Seller verification</Link></section>;
  return <div className="stack">{message && <p className="form-message" role="status">{message}{message.includes("Sign in") && <> <Link href="/sign-in" style={{ color: "#a9b8ff" }}>Sign in</Link></>}</p>}{listings.map((listing) => <article className="panel" key={listing.id} style={{ overflow: "hidden" }}><div className="grid-2"><div style={{ position: "relative", minHeight: 220, background: "#171b23" }}>{listing.game.thumbnailUrl ? <Image src={listing.game.thumbnailUrl} alt={`Original Roblox thumbnail for ${listing.game.title}`} fill sizes="(max-width: 760px) 100vw, 50vw" unoptimized /> : <div className="game-image-empty" style={{ height: "100%" }}>Roblox thumbnail unavailable</div>}</div><div className="panel-pad"><span className="status-pill status-running">VERIFIED SELLER</span><h2 style={{ margin: "12px 0 6px", fontSize: 20 }}>{listing.title}</h2><p className="muted" style={{ lineHeight: 1.6 }}>{listing.description}</p><div className="data-row"><span>Experience</span><strong>{listing.game.title}</strong></div><div className="data-row"><span>Creator</span><strong>{listing.game.creatorName ?? "Unavailable"}</strong></div><div className="data-row"><span>Public CCU</span><strong>{listing.game.currentCcu == null ? "Unavailable" : Number(listing.game.currentCcu).toLocaleString()}</strong></div><div className="data-row"><span>Verified seller</span><strong>{listing.sellerProfile.robloxUsername ? `@${listing.sellerProfile.robloxUsername}` : "Profile verified"}</strong></div>{listing.askingTerms && <div className="notice" style={{ margin: "12px 0" }}>{listing.askingTerms}</div>}<div className="page-actions"><Link className="button button-small" href={`/games/${listing.game.id}`}>Research game</Link><a className="button button-small" href={listing.game.gameUrl} target="_blank" rel="noopener noreferrer">Open Roblox ↗</a><button className="button button-small" onClick={() => { setReportId(listing.id); setMessage(""); }}>Report</button></div>{reportId === listing.id && <div className="stack" style={{ marginTop: 12 }}><label className="field">Reason<input className="control" minLength={5} maxLength={200} value={reportReason} onChange={(event) => setReportReason(event.target.value)} placeholder="Misleading claim, impersonation, etc." /></label><label className="field">Details<textarea className="control" rows={2} maxLength={2000} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} /></label><div className="page-actions"><button className="button button-primary button-small" disabled={reportReason.trim().length < 5} onClick={() => void report()}>Submit report</button><button className="button button-small" onClick={() => setReportId("")}>Cancel</button></div></div>}</div></div></article>)}</div>;
}
