import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"]);
    const url = new URL(request.url);
    const take = Math.max(1, Math.min(100, Number(url.searchParams.get("take") ?? 50) || 50));
    const events = await getPrisma().auditLog.findMany({ orderBy: { createdAt: "desc" }, take });
    return Response.json({ data: events });
  } catch (error) { return accessErrorResponse(error); }
}
