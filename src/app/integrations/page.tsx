import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { IntegrationCenter } from "@/components/integration-center";
export const metadata: Metadata = { title: "Integration Center" };
export default function IntegrationsPage() { return <AppShell><header className="page-head"><div><h1>Integration Center</h1><p>Review provider status, credentials, tests, and usage.</p></div></header><IntegrationCenter /></AppShell>; }
