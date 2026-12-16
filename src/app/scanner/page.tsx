import { ScannerView } from "@/components/scanner-view";
export const metadata = { title: "Scanner controls" };
export default function ScannerPage() { return <main className="workspace-main"><header className="page-head"><div><div className="eyebrow">OPERATIONS</div><h1>Discovery scanner</h1><p>Worker status, source-policy gate, query set, and guarded controls.</p></div></header><ScannerView /></main>; }
