import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const db = getPrisma();
    const [leads, availableGames] = await Promise.all([
      db.scoutLead.findMany({
        orderBy: { updatedAt: "desc" },
        take: 200,
        include: {
          game: { select: { id: true, title: true, gameUrl: true, creatorName: true, creatorId: true, currentCcu: true, totalVisits: true, favorites: true, thumbnailUrl: true, eligibility: true } },
          evidence: { orderBy: { createdAt: "desc" }, include: { mediaObject: { select: { id: true, contentType: true, bytes: true, status: true } } } },
          assignedTo: { select: { id: true, name: true, username: true } }
        }
      }),
      db.game.findMany({ where: { eligibility: "QUALIFIED" }, orderBy: [{ currentCcu: "desc" }, { lastObservedAt: "desc" }], take: 100, select: { id: true, title: true, creatorName: true, gameUrl: true, currentCcu: true, totalVisits: true } })
    ]);
    return jsonWithBigInt({ leads, availableGames }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return accessErrorResponse(error); }
}

const createSchema = z.object({ gameId: z.string().min(8).max(32), reason: z.string().trim().min(5).max(500) });

export async function POST(request: Request) {
  try {
    const identity = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Select a qualified game and provide an audit reason." }, { status: 400 });
    const db = getPrisma();
    const game = await db.game.findUnique({ where: { id: parsed.data.gameId }, select: { id: true, title: true, eligibility: true } });
    if (!game) return Response.json({ error: "Game not found. Run discovery first." }, { status: 404 });
    if (game.eligibility !== "QUALIFIED") return Response.json({ error: "Only qualified opportunities can enter the scouting pipeline." }, { status: 409 });
    if (await db.scoutLead.findUnique({ where: { gameId: game.id }, select: { id: true } })) return Response.json({ error: "This game already has a scouting record; open the existing record instead." }, { status: 409 });
    const lead = await db.$transaction(async (tx) => {
      const created = await tx.scoutLead.create({ data: { gameId: game.id, createdById: identity.id, assignedToId: identity.id } });
      await tx.auditLog.create({ data: { actorUserId: identity.id, action: "scouting.lead.created", targetType: "scout_lead", targetId: created.id, reason: parsed.data.reason, after: { gameId: game.id, title: game.title }, outcome: "SUCCESS" } });
      return created;
    });
    return Response.json({ lead }, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return Response.json({ error: "This game already has a scouting record; refresh and open it." }, { status: 409 });
    return accessErrorResponse(error);
  }
}
