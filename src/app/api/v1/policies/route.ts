import { ensurePolicyDocuments, POLICIES } from "@/content/policies";
import { getPrisma } from "@/lib/prisma";
import { getIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  await ensurePolicyDocuments();
  const identity = await getIdentity(request.headers);
  const documents = await getPrisma().policyDocument.findMany({ where: { type: { in: POLICIES.map((policy) => policy.type) } }, orderBy: [{ type: "asc" }, { createdAt: "desc" }] });
  const acceptances = identity ? await getPrisma().policyAcceptance.findMany({ where: { userId: identity.id }, select: { policyId: true } }) : [];
  const accepted = new Set(acceptances.map((item) => item.policyId));
  return Response.json({ data: documents.map((item) => ({ ...item, accepted: accepted.has(item.id) })) });
}
