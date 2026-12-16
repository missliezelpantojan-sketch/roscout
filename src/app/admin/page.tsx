import { AdminConsole } from "@/components/admin-console";
export const metadata = { title: "Admin console" };
export default function AdminPage() { return <main className="workspace-main"><header className="page-head"><div><div className="eyebrow">RESTRICTED OPERATIONS</div><h1>Admin console</h1><p>Review accounts, seller claims, marketplace listings, reports, appeals, and the append-only audit trail.</p></div></header><AdminConsole /></main>; }
