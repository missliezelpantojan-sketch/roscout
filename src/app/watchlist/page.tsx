import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { WatchlistView } from "@/components/watchlist-view";
export const metadata: Metadata = { title: "Watchlist" };
export default function WatchlistPage() { return <AppShell><header className="page-head"><div><h1>Watchlist</h1><p>Your saved games, private notes, and folders.</p></div></header><WatchlistView /></AppShell>; }
