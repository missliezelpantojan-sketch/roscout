import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
const evidenceSchema = z.object({ verificationId: z.string().min(8).max(32), description: z.string().trim().min(20).max(1000), sourceUrl: z.string().url().max(1000).optional() });
export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = evidenceSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide an evidence description of at least 20 characters." }, { status: 400 });
    if (parsed.data.sourceUrl && new URL(parsed.data.sourceUrl).protocol !== "https:") return Response.json({ error: "Evidence links must use HTTPS." }, { status: 400 });
    const db = getPrisma();
    const verification = await db.sellerVerification.findFirst({ where: { id: parsed.data.verificationId, sellerProfile: { userId: identity.id }, status: { in: ["ADDITIONAL_EVIDENCE_REQUIRED", "UNDER_REVIEW"] } } });
    if (!verification) return Response.json({ error: "An open seller verification was not found." }, { status: 404 });
    const evidence = await db.sellerEvidence.create({ data: { verificationId: verification.id, evidenceType: "seller_submitted_note", sourceUrl: parsed.data.sourceUrl, description: parsed.data.description } });
    await db.activityEvent.create({ data: { userId: identity.id, eventType: "seller.evidence.submitted", summary: "Added information to a seller verification request.", objectType: "seller_verification", objectId: verification.id } });
    return Response.json({ evidence: { id: evidence.id, createdAt: evidence.createdAt }, message: "Evidence was attached for human review. It is not automatically treated as proof." }, { status: 201 });
  } catch (error) { return accessErrorResponse(error); }
}
