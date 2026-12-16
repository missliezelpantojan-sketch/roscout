import type { Metadata } from "next";
import Link from "next/link";
import { PolicyView } from "@/components/policy-view";

const titles: Record<string, string> = { terms: "Terms of Service", privacy: "Privacy Notice", cookies: "Cookie Notice", seller: "Seller Terms", listings: "Game Listing Rules", community: "Community Rules" };
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const { slug } = await params; return { title: titles[slug] ?? "Policy" }; }
export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const title = titles[slug];
  if (!title) return <main className="workspace-main"><h1>Policy not found</h1><Link href="/">Back</Link></main>;
  return <main className="workspace-main" style={{ maxWidth: 1000, margin: "0 auto" }}><p><Link className="button button-small" href="/">← RoScout</Link></p><header className="page-head"><div><h1>{title}</h1><p>Current version and acceptance status.</p></div></header><PolicyView slug={slug} /></main>;
}
