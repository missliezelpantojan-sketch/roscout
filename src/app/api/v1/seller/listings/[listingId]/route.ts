import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

const updateSchema = z.object({
  action: z.enum(["save", "submit", "archive"]),
  title: z.string().trim().min(5).max(100).optional(),
  description: z.string().trim().min(30).max(4000).optional(),
  askingTerms: z.string().trim().max(1000).nullable().optional()
});
export async function PATCH(request: Request, context: { params: Promise<{ listingId: string }> }) {
  try {
    const identity = await requireIdentity(request.headers);
    const { listingId } = await context.params;
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Check the listing fields and action." }, { status: 400 });
    const db = getPrisma();
    const listing = await db.sellerListing.findFirst({ where: { id: listingId, sellerProfile: { userId: identity.id } }, include: { sellerProfile: true } });
    if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
    if (parsed.data.action === "submit") {
      if (listing.sellerProfile.status !== "VERIFIED" || !listing.sellerProfile.expiresAt || listing.sellerProfile.expiresAt <= new Date()) return Response.json({ error: "An active verified seller profile is required to submit a listing." }, { status: 403 });
      if (listing.status !== "DRAFT" && listing.status !== "REJECTED") return Response.json({ error: "Only a draft or rejected listing can be submitted." }, { status: 409 });
      const title = parsed.data.title ?? listing.title;
      const description = parsed.data.description ?? listing.description;
      if (title.length < 5 || description.length < 30) return Response.json({ error: "Complete the listing title and description before submission." }, { status: 400 });
      const updated = await db.sellerListing.update({ where: { id: listing.id }, data: { title, description, askingTerms: parsed.data.askingTerms, status: "SUBMITTED", submittedAt: new Date(), rejectionReason: null } });
      await db.auditLog.create({ data: { actorUserId: identity.id, action: "seller.listing.submitted", targetType: "seller_listing", targetId: listing.id, reason: "Seller submitted a listing for review.", after: { status: updated.status }, outcome: "SUCCESS" } });
      return Response.json({ data: updated });
    }
    if (parsed.data.action === "archive") {
      if (!["DRAFT", "REJECTED", "PUBLISHED"].includes(listing.status)) return Response.json({ error: "This listing cannot be archived in its current state." }, { status: 409 });
      const updated = await db.sellerListing.update({ where: { id: listing.id }, data: { status: "ARCHIVED" } });
      await db.activityEvent.create({ data: { userId: identity.id, eventType: "seller.listing.archived", summary: `Archived listing “${listing.title}”.`, objectType: "seller_listing", objectId: listing.id } });
      return Response.json({ data: updated });
    }
    if (listing.status !== "DRAFT" && listing.status !== "REJECTED") return Response.json({ error: "Only draft or rejected listings can be edited." }, { status: 409 });
    const updated = await db.sellerListing.update({ where: { id: listing.id }, data: { title: parsed.data.title ?? listing.title, description: parsed.data.description ?? listing.description, askingTerms: parsed.data.askingTerms } });
    return Response.json({ data: updated });
  } catch (error) { return accessErrorResponse(error); }
}
