import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";

export const runtime = "nodejs";

const listingSchema = z.object({ gameId: z.string().min(8).max(32), title: z.string().trim().min(5).max(100), description: z.string().trim().min(30).max(4000), askingTerms: z.string().trim().max(1000).optional() });
export async function GET(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const profile = await getPrisma().sellerProfile.findUnique({ where: { userId: identity.id }, select: { id: true, status: true, expiresAt: true } });
    if (!profile) return Response.json({ data: [] });
    const listings = await getPrisma().sellerListing.findMany({ where: { sellerProfileId: profile.id }, include: { game: { select: { id: true, title: true, thumbnailUrl: true, gameUrl: true } } }, orderBy: { updatedAt: "desc" } });
    return jsonWithBigInt({ data: listings, sellerStatus: profile.status, expiresAt: profile.expiresAt });
  } catch (error) { return accessErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = listingSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Provide a game, listing title, and description." }, { status: 400 });
    const db = getPrisma();
    const profile = await db.sellerProfile.findUnique({ where: { userId: identity.id } });
    if (!profile || profile.status !== "VERIFIED" || !profile.expiresAt || profile.expiresAt <= new Date()) return Response.json({ error: "An active verified seller profile is required to create a listing." }, { status: 403 });
    const verification = await db.sellerVerification.findFirst({ where: { sellerProfileId: profile.id, status: "VERIFIED" }, orderBy: { reviewedAt: "desc" } });
    const game = await db.game.findUnique({ where: { id: parsed.data.gameId }, select: { id: true } });
    if (!game) return Response.json({ error: "Game not found." }, { status: 404 });
    const listing = await db.sellerListing.create({ data: { sellerProfileId: profile.id, gameId: game.id, verificationId: verification?.id, title: parsed.data.title, description: parsed.data.description, askingTerms: parsed.data.askingTerms } });
    await db.activityEvent.create({ data: { userId: identity.id, eventType: "seller.listing.created", summary: `Created draft listing “${listing.title}”.`, objectType: "seller_listing", objectId: listing.id } });
    return Response.json({ data: listing }, { status: 201 });
  } catch (error) { return accessErrorResponse(error); }
}
