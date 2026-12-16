import { createHmac } from "node:crypto";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";
import { getServerEnv } from "@/lib/env";

export const runtime = "nodejs";

const acceptSchema = z.object({ policyId: z.string().min(8).max(32) });
export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = acceptSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose a policy document to accept." }, { status: 400 });
    const db = getPrisma();
    const policy = await db.policyDocument.findUnique({ where: { id: parsed.data.policyId } });
    if (!policy) return Response.json({ error: "Policy document not found." }, { status: 404 });
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const ipHash = createHmac("sha256", getServerEnv().OTP_PEPPER).update(ip).digest("hex");
    const result = await db.policyAcceptance.upsert({
      where: { userId_policyId: { userId: identity.id, policyId: policy.id } },
      create: { userId: identity.id, policyId: policy.id, ipHash, userAgent: request.headers.get("user-agent")?.slice(0, 512) ?? null },
      update: { acceptedAt: new Date(), ipHash, userAgent: request.headers.get("user-agent")?.slice(0, 512) ?? null }
    });
    await db.auditLog.create({ data: { actorUserId: identity.id, action: "policy.accepted", targetType: "policy_document", targetId: policy.id, reason: `Accepted ${policy.type} ${policy.version}.`, after: { type: policy.type, version: policy.version }, outcome: "SUCCESS" } });
    return Response.json({ success: true, acceptedAt: result.acceptedAt });
  } catch (error) { return accessErrorResponse(error); }
}
