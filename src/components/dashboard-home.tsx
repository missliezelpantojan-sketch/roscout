"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type DashboardData = { user: { name: string; email: string; username: string | null; roles: string[]; emailVerified: boolean; twoFactorEnabled: boolean }; watchlistCount: number; unreadNotifications: number };
export function DashboardHome() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { void fetch("/api/v1/me", { cache: "no-store" }).then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error ?? "Sign in to view your workspace."); setData(body); }).catch((cause) => setError(cause instanceof Error ? cause.message : "Sign in to view your workspace.")); }, []);
  if (error) return <section className="panel empty-state"><h2>Sign in to open your workspace</h2><p>{error}</p><Link className="button button-primary" href="/sign-in">Sign in</Link></section>;
  if (!data) return <section className="panel empty-state"><p>Loading account information…</p></section>;
  return <>
    <header className="page-head"><div><h1>Welcome back, {data.user.name}</h1><p>Research and account activity in one place.</p></div><div className="page-actions"><Link className="button button-primary" href="/discover">Discover games</Link><Link className="button" href="/settings">Account settings</Link></div></header>
    {!data.user.emailVerified && <div className="notice" style={{ marginBottom: 16 }}>Your email has not been verified. Check your inbox for the six-digit verification code before using account features.</div>}
    <section className="grid-2">
      <article className="panel panel-pad"><div className="eyebrow">ACCOUNT</div><div className="data-row"><span>Username</span><strong>{data.user.username ? `@${data.user.username}` : "Not set"}</strong></div><div className="data-row"><span>Email verification</span><strong>{data.user.emailVerified ? "Verified" : "Pending"}</strong></div><div className="data-row"><span>Authenticator MFA</span><strong>{data.user.twoFactorEnabled ? "Enabled" : "Not enabled"}</strong></div><div className="data-row"><span>Roles</span><strong>{data.user.roles.join(", ") || "Member"}</strong></div></article>
      <article className="panel panel-pad"><div className="eyebrow">YOUR WORKSPACE</div><div className="data-row"><span>Saved games</span><strong>{data.watchlistCount}</strong></div><div className="data-row"><span>Unread notifications</span><strong>{data.unreadNotifications}</strong></div><div className="data-row"><span>Discovery data</span><strong>Live data only</strong></div><p className="muted" style={{ lineHeight: 1.6 }}>Discovery feeds only include qualified games with source observations. If no games are available, RoScout reports an empty state instead of sample cards.</p><div className="page-actions"><Link className="button button-small" href="/watchlist">Open watchlist</Link><Link className="button button-small" href="/notifications">Notifications</Link></div></article>
    </section>
    <section className="panel panel-pad" style={{ marginTop: 14 }}><h2 style={{ margin: "0 0 7px", fontSize: 16 }}>Research flow</h2><p className="muted" style={{ margin: "0 0 14px", lineHeight: 1.6 }}>Discover a game, review its public metrics and historical observations, then save it to a persistent private watchlist. Scores show their evidence and omit unsupported factors.</p><Link className="button button-primary" href="/discover">Open Discover games</Link></section>
  </>;
}
