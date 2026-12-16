import { ScoutingView } from "@/components/scouting-view";

export const metadata = { title: "Scouting pipeline" };

export default function ScoutingPage() {
  return <main className="workspace-main">
    <header className="page-head"><div><div className="eyebrow">PRIVATE · STAFF ONLY</div><h1>Scouting pipeline</h1><p>Research qualified games, log creator outreach, collect owner-authorized analytics, and prepare a complete LiveOps handoff.</p></div></header>
    <ScoutingView />
  </main>;
}
