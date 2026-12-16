import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"]);
    const url = new URL(request.url);
    const page = Math.max(1, Math.min(10_000, Number(url.searchParams.get("page") ?? 1) || 1));
    const pageSize = Math.max(10, Math.min(100, Number(url.searchParams.get("pageSize") ?? 30) || 30));
    const status = url.searchParams.get("status");
    const allowed = ["QUEUED", "RUNNING", "SUCCEEDED", "PARTIAL", "FAILED", "CANCELLED"] as const;
    const where = status && allowed.includes(status as typeof allowed[number]) ? { status: status as typeof allowed[number] } : {};
    const db = getPrisma();
    const [data, total] = await Promise.all([
      db.scanRun.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { query: { select: { phrase: true, category: true } } } }),
      db.scanRun.count({ where })
    ]);
    return jsonWithBigInt({ data, page, pageSize, total });
  } catch (error) { return accessErrorResponse(error); }
}
