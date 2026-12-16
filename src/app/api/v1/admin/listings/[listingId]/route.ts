import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

const reviewSchema = z.object({ action: z.enum(["approve", "reject", "remove"]), reason: z.string().trim().min(8).max(1000) });
export async function PATCH(request: Request, context: { params: Promise<{ listingId: string }> }) {
  try {
    const actor = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const { listingId } = await context.params;
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Choose a listing action and provide a reason." }, { status: 400 });
    const db = getPrisma();
    const listing = await db.sellerListing.findUnique({ where: { id: listingId }, include: { sellerProfile: true } });
    if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
    if (parsed.data.action === "approve" && (listing.sellerProfile.status !== "VERIFIED" || !listing.sellerProfile.expiresAt || listing.sellerProfile.expiresAt <= new Date())) return Response.json({ error: "The seller's verification must be active at publication time." }, { status: 409 });
    if (parsed.data.action === "approve" && listing.status !== "SUBMITTED" && listing.status !== "UNDER_REVIEW") return Response.json({ error: "Only a submitted listing can be published." }, { status: 409 });
    const nextStatus = parsed.data.action === "approve" ? "PUBLISHED" : parsed.data.action === "reject" ? "REJECTED" : "REMOVED";
    const result = await db.$transaction(async (tx) => {
      const updated = await tx.sellerListing.update({ where: { id: listing.id }, data: { status: nextStatus, reviewerId: actor.id, reviewedAt: new Date(), rejectionReason: parsed.data.action === "reject" ? parsed.data.reason : null } });
      await tx.notification.create({ data: { userId: listing.sellerProfile.userId, kind: "seller.listing.reviewed", title: `Listing ${nextStatus.toLowerCase()}`, body: parsed.data.reason, data: { listingId: listing.id, status: nextStatus } } });
      await tx.auditLog.create({ data: { actorUserId: actor.id, action: `seller.listing.${parsed.data.action}`, targetType: "seller_listing", targetId: listing.id, reason: parsed.data.reason, before: { status: listing.status }, after: { status: nextStatus }, outcome: "SUCCESS" } });
      return updated;
    });
    return Response.json({ data: result });
  } catch (error) { return accessErrorResponse(error); }
}
