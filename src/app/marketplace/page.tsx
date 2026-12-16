import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { MarketplaceView } from "@/components/marketplace-view";
export const metadata: Metadata = { title: "Seller marketplace" };
export default function MarketplacePage() { return <AppShell><header className="page-head"><div><h1>Seller marketplace</h1><p>Moderator-approved listings from currently verified sellers.</p></div></header><MarketplaceView /></AppShell>; }
