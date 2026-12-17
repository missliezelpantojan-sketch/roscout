"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

const links = [
  { label: "Overview", href: "/dashboard", icon: "▦" },
  { label: "Discover games", href: "/discover", icon: "⌕" },
  { label: "Developer rankings", href: "/developers", icon: "↗" },
  { label: "Watchlist", href: "/watchlist", icon: "☆" },
  { label: "Seller marketplace", href: "/marketplace", icon: "◇" },
  { label: "Seller verification", href: "/seller", icon: "✓" },
  { label: "Scanner", href: "/scanner", icon: "◉" },
  { label: "Scan history", href: "/scan-history", icon: "≋" },
  { label: "Notifications", href: "/notifications", icon: "♧" },
  { label: "Activity", href: "/activity", icon: "◷" },
  { label: "Integration Center", href: "/integrations", icon: "⛭" },
  { label: "Settings", href: "/settings", icon: "⚙" }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  async function signOut() { await authClient.signOut(); router.push("/"); router.refresh(); }
  return <div className="workspace">
    <header className="mobile-topbar">
      <button type="button" className="button button-small" aria-expanded={open} aria-controls="rosc-sidebar" onClick={() => setOpen((value) => !value)}>{open ? "Close" : "Menu"}</button>
      <Link className="brand" href="/dashboard"><span className="brand-mark">R</span><span className="brand-copy">RO SCOUT<small>OPPORTUNITY INTELLIGENCE</small></span></Link>
      <Link className="button button-small button-quiet" href="/settings">Account</Link>
    </header>
    <aside id="rosc-sidebar" className={`sidebar${open ? " open" : ""}`}>
      <div className="sidebar-brand"><Link className="brand" href="/dashboard" onClick={() => setOpen(false)}><span className="brand-mark">R</span><span className="brand-copy">RO SCOUT<small>OPPORTUNITY INTELLIGENCE</small></span></Link></div>
      <div className="nav-label">Workspace</div>
      <nav className="side-nav" aria-label="Workspace">
        {links.map((item) => <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={`side-link${pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`)) ? " active" : ""}`}><span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.label}</Link>)}
      </nav>
      <div className="nav-label">Administration</div>
      <nav className="side-nav" aria-label="Administration">
        <Link href="/scouting" onClick={() => setOpen(false)} className={`side-link${pathname.startsWith("/scouting") ? " active" : ""}`}><span className="nav-icon" aria-hidden="true">↗</span>Scouting pipeline</Link>
        <Link href="/admin" onClick={() => setOpen(false)} className={`side-link${pathname.startsWith("/admin") ? " active" : ""}`}><span className="nav-icon" aria-hidden="true">⌘</span>Admin console</Link>
      </nav>
      <div className="sidebar-bottom"><strong>PUBLIC DATA SOURCES</strong>No Roblox account, cookie, or paid key is requested for public discovery. Experimental web search stays off until reviewed.<br /><br /><button className="button button-small button-quiet" style={{ width: "100%", justifyContent: "flex-start" }} onClick={() => void signOut()}>Sign out</button><div style={{ marginTop: 8 }}>RoScout · v0.1</div></div>
    </aside>
    <main className="workspace-main">{children}</main>
  </div>;
}
