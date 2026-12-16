import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { SellerDashboard } from "@/components/seller-dashboard";
export const metadata: Metadata = { title: "Seller verification" };
export default function SellerPage() { return <AppShell><header className="page-head"><div><h1>Seller verification</h1><p>Verify a specific creator relationship and submit claims for human review.</p></div></header><SellerDashboard /></AppShell>; }
