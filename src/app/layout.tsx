import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "RoScout — Roblox Opportunity Intelligence", template: "%s · RoScout" },
  description: "Research Roblox experiences with attributed public data, transparent scoring, and persistent watchlists.",
  applicationName: "RoScout"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
