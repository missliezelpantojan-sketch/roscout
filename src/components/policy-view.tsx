"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Policy = { id: string; type: string; version: string; title: string; content: string; status: string; effectiveAt: string | null; createdAt: string; accepted: boolean };
const typeBySlug: Record<string, string> = { terms: "TERMS", privacy: "PRIVACY", cookies: "COOKIE", seller: "SELLER_TERMS", listings: "LISTING_RULES", community: "COMMUNITY_RULES" };

export function PolicyView({ slug }: { slug: string }) {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [message, setMessage] = useState("");
  const [readToEnd, setReadToEnd] = useState(false);
  useEffect(() => {
    void fetch("/api/v1/policies", { cache: "no-store" }).then((response) => response.json()).then((result) => {
      const document = (result.data as Policy[]).filter((item) => item.type === typeBySlug[slug]).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      setPolicy(document ?? null);
    }).catch(() => setMessage("Policy text is currently unavailable."));
  }, [slug]);
  async function accept() {
    if (!policy) return;
    setMessage("");
    try {
      const response = await fetch("/api/v1/policies/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ policyId: policy.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not record acceptance.");
      setPolicy({ ...policy, accepted: true });
      setMessage("Acceptance recorded with this document version and timestamp.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not record acceptance."); }
  }
  if (!policy) return <p className="muted">Loading policy document… {message}</p>;
  return <>
    <div className="notice" style={{ margin: "18px 0" }}>DRAFT DOCUMENT. This text requires review by the RoScout operator and local counsel before public launch. Current status: {policy.status}.</div>
    <div className="muted" style={{ marginBottom: 15 }}>Version {policy.version}{policy.effectiveAt ? ` · effective ${new Date(policy.effectiveAt).toLocaleDateString()}` : " · not effective"}</div>
    <div className="policy-content" onScroll={(event) => { const element = event.currentTarget; if (element.scrollTop + element.clientHeight >= element.scrollHeight - 4) setReadToEnd(true); }} style={policy.type === "TERMS" ? { maxHeight: "65vh", overflowY: "auto", border: "1px solid #2a303d", borderRadius: 10, padding: 18 } : undefined}>{policy.content}</div>
    {policy.type === "TERMS" && <p className="muted" style={{ fontSize: 12 }}>{readToEnd ? "You reached the end of the Terms." : "Scroll to the end of the Terms before accepting."}</p>}
    <div style={{ marginTop: 22, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}><button className="button button-primary" onClick={() => void accept()} disabled={policy.accepted || (policy.type === "TERMS" && !readToEnd)}>{policy.accepted ? "Accepted" : "Accept this version"}</button><span className="muted" role="status">{message}</span></div>
    <p className="muted" style={{ marginTop: 24, fontSize: 12 }}>Other documents: {Object.keys(typeBySlug).filter((item) => item !== slug).map((item) => <span key={item}><Link style={{ color: "#a9b8ff" }} href={`/policies/${item}`}>{item}</Link> · </span>)}</p>
  </>;
}
