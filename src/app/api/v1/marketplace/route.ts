import { getPrisma } from "@/lib/prisma";
import { jsonWithBigInt } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const listings = await getPrisma().sellerListing.findMany({
    where: { status: "PUBLISHED", sellerProfile: { status: "VERIFIED", expiresAt: { gt: new Date() } } },
    include: { game: true, sellerProfile: { select: { robloxUsername: true, verifiedAt: true, expiresAt: true } } },
    orderBy: { reviewedAt: "desc" },
    take: 100
  });
  return jsonWithBigInt({ data: listings });
}
