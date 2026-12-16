import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { AccountFeed } from "@/components/account-feed";
export const metadata: Metadata = { title: "Activity history" };
export default function ActivityPage() { return <AppShell><header className="page-head"><div><h1>Activity history</h1><p>Your persistent account events.</p></div></header><AccountFeed mode="activity" /></AppShell>; }
