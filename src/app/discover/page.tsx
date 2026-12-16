import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { DiscoverFeed } from "@/components/discover-feed";

export const metadata: Metadata = { title: "Discover games" };

export default function DiscoverPage() {
  return <AppShell><header className="page-head"><div><h1>Discover games</h1><p>Explore Roblox experiences with attributed public metrics and evidence-based scoring.</p></div></header><DiscoverFeed /></AppShell>;
}
