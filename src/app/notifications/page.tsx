import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { AccountFeed } from "@/components/account-feed";
export const metadata: Metadata = { title: "Notifications" };
export default function NotificationsPage() { return <AppShell><header className="page-head"><div><h1>Notifications</h1><p>Seller review, security, and account updates.</p></div></header><AccountFeed mode="notifications" /></AppShell>; }
