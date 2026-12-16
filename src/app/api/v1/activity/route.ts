import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const events = await getPrisma().activityEvent.findMany({ where: { userId: identity.id }, orderBy: { createdAt: "desc" }, take: 100 });
    return Response.json({ data: events });
  } catch (error) { return accessErrorResponse(error); }
}
