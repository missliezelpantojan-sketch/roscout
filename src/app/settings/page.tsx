import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { SettingsView } from "@/components/settings-view";
export const metadata: Metadata = { title: "Settings" };
export default function SettingsPage() { return <AppShell><header className="page-head"><div><h1>Settings</h1><p>Profile, sign-in security, sessions, and policy acknowledgements.</p></div></header><SettingsView /></AppShell>; }
