import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { DeveloperRanking } from "@/components/developer-ranking";

export const metadata: Metadata = { title: "Developer rankings" };

export default function DevelopersPage() {
  return <AppShell><header className="page-head"><div><div className="eyebrow">PUBLIC METRICS LEADERBOARD</div><h1>Developer rankings</h1><p>Compare creators by aggregate activity across qualified games observed by RoScout.</p></div></header><DeveloperRanking /></AppShell>;
}
