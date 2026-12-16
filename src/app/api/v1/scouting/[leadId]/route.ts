import { Prisma } from "@/generated/prisma/client";
import { areScoutScreeningChecksClear, canTransitionScoutLead, REQUIRED_SCOUT_EVIDENCE } from "@/lib/scouting-shared";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const passReasons = ["ALREADY_IN_CONTACT", "DUPLICATE_SUBMISSION", "TICKET_CLOSED", "TICKET_REMOVED", "INELIGIBLE", "NO_RESPONSE", "OTHER"] as const;
const screeningChecksSchema = z.object({
  originalWorkReviewed: z.boolean(),
  notModded: z.boolean(),
  noKnownDmcA: z.boolean(),
  productionQualityReviewed: z.boolean(),
  statisticsLookOrganic: z.boolean()
});
function isHttpsUrl(value: string): boolean {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}
const httpsUrl = z.string().url().max(800).refine(isHttpsUrl, "Use an HTTPS link.").nullable().optional();
const discordUrl = z.string().url().max(800).refine((value) => {
  if (!isHttpsUrl(value)) return false;
  const host = new URL(value).hostname.toLowerCase();
  return ["discord.com", "www.discord.com", "discord.gg"].includes(host);
}, "Use an HTTPS Discord or Discord invite URL.").nullable().optional();

const patchSchema = z.object({
  status: z.enum(["NEW", "RESEARCHING", "CONTACTED", "INTERESTED", "GROUP_CHAT_REQUESTED", "GROUP_CHAT_CREATED", "SUBMITTED", "UNDER_REVIEW", "LIVEOPS_ACTIVE", "PASS"]).optional(),
  screeningStatus: z.enum(["PENDING", "NEEDS_REVIEW", "CLEAR"]).optional(),
  screeningChecks: screeningChecksSchema.optional(),
  creatorDiscord: z.string().trim().max(100).nullable().optional(),
  creatorDiscordUrl: discordUrl,
  creatorContactSourceUrl: httpsUrl,
  contactNotes: z.string().trim().max(3000).nullable().optional(),
  groupChatUrl: discordUrl,
  currentOffer: z.string().trim().max(300).nullable().optional(),
  expectedOwnershipPercent: z.number().finite().min(0).max(50).nullable().optional(),
  evaluationValue: z.number().finite().min(0).max(1_000_000_000_000_000).nullable().optional(),
  evaluationCurrency: z.enum(["USD", "ROBUX"]).nullable().optional(),
  evaluationBasis: z.string().trim().max(3000).nullable().optional(),
  liveOpsCadence: z.enum(["WEEKLY", "BIWEEKLY", "OTHER"]).nullable().optional(),
  passReason: z.enum(passReasons).nullable().optional(),
  handoffConfirmed: z.boolean().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  reason: z.string().trim().min(5).max(500)
});

function auditSnapshot(lead: { status: string; screeningStatus: string; expectedOwnershipPercent: Prisma.Decimal | null; evaluationValue: Prisma.Decimal | null; evaluationCurrency: string | null }) {
  return { status: lead.status, screeningStatus: lead.screeningStatus, expectedOwnershipPercent: lead.expectedOwnershipPercent?.toString() ?? null, evaluationValue: lead.evaluationValue?.toString() ?? null, evaluationCurrency: lead.evaluationCurrency };
}

export async function PATCH(request: Request, context: { params: Promise<{ leadId: string }> }) {
  try {
    const identity = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const { leadId } = await context.params;
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Correct the scouting fields and include a reason for this change." }, { status: 400 });
    const db = getPrisma();
    const before = await db.scoutLead.findUnique({ where: { id: leadId }, include: { game: { select: { title: true, gameUrl: true } }, evidence: { where: { mediaObject: { status: "READY" } }, select: { kind: true, readableConfirmed: true, currentConfirmed: true, consentConfirmed: true, screenshotTakenAt: true } } } });
    if (!before) return Response.json({ error: "Scouting record not found." }, { status: 404 });

    const nextStatus = parsed.data.status ?? before.status;
    if (!canTransitionScoutLead(before.status, nextStatus)) return Response.json({ error: `This record cannot move from ${before.status} to ${nextStatus}.` }, { status: 409 });
    const nextScreeningStatus = parsed.data.screeningStatus ?? before.screeningStatus;
    const screeningChecks = parsed.data.screeningChecks ?? (before.screeningChecks as Record<string, boolean> | null);
    if (nextScreeningStatus === "CLEAR" && !areScoutScreeningChecksClear(screeningChecks)) return Response.json({ error: "All five game-fit checks must be confirmed before screening can be marked clear. Use Needs review when uncertain." }, { status: 400 });
    const passReason = parsed.data.passReason === undefined ? before.passReason : parsed.data.passReason;
    if (nextStatus === "PASS" && !passReason) return Response.json({ error: "Choose why this game is a pass." }, { status: 400 });
    if (nextStatus !== "PASS" && parsed.data.passReason && nextStatus !== before.status) return Response.json({ error: "A pass reason can only be set when the record is moved to Pass." }, { status: 400 });

    const currentOffer = parsed.data.currentOffer === undefined ? before.currentOffer : parsed.data.currentOffer;
    const expectedOwnershipPercent = parsed.data.expectedOwnershipPercent === undefined ? before.expectedOwnershipPercent : parsed.data.expectedOwnershipPercent;
    const evaluationValue = parsed.data.evaluationValue === undefined ? before.evaluationValue : parsed.data.evaluationValue;
    const evaluationCurrency = parsed.data.evaluationCurrency === undefined ? before.evaluationCurrency : parsed.data.evaluationCurrency;
    if ((evaluationValue == null) !== (evaluationCurrency == null)) return Response.json({ error: "Set both an evaluation value and its currency, or leave both blank." }, { status: 400 });

    if (nextStatus === "SUBMITTED" && before.status !== "SUBMITTED") {
      const evidenceKinds = before.evidence.filter((item) => item.readableConfirmed && item.currentConfirmed && item.consentConfirmed && item.screenshotTakenAt <= new Date()).map((item) => item.kind);
      const missing = REQUIRED_SCOUT_EVIDENCE.filter(({ kind }) => !evidenceKinds.includes(kind)).map(({ label }) => label);
      if (missing.length) return Response.json({ error: "The LiveOps packet is missing clear, current screenshots or creator permission confirmation.", missingEvidence: missing }, { status: 409 });
      if (nextScreeningStatus !== "CLEAR" || !areScoutScreeningChecksClear(screeningChecks)) return Response.json({ error: "Complete all five game-fit checks before submitting. Keep uncertain claims in Needs review." }, { status: 409 });
      if (!currentOffer?.trim() && expectedOwnershipPercent == null) return Response.json({ error: "Add the current offer or expected ownership percentage." }, { status: 409 });
      if (!parsed.data.handoffConfirmed) return Response.json({ error: "Confirm that the game link and all analytics screenshots have been shared with the interested creator's group chat." }, { status: 409 });
    }

    const data: Prisma.ScoutLeadUpdateInput = {
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.screeningStatus ? { screeningStatus: parsed.data.screeningStatus } : {}),
      ...(parsed.data.screeningChecks ? { screeningChecks: parsed.data.screeningChecks } : {}),
      ...(parsed.data.creatorDiscord !== undefined ? { creatorDiscord: parsed.data.creatorDiscord } : {}),
      ...(parsed.data.creatorDiscordUrl !== undefined ? { creatorDiscordUrl: parsed.data.creatorDiscordUrl } : {}),
      ...(parsed.data.creatorContactSourceUrl !== undefined ? { creatorContactSourceUrl: parsed.data.creatorContactSourceUrl } : {}),
      ...(parsed.data.contactNotes !== undefined ? { contactNotes: parsed.data.contactNotes } : {}),
      ...(parsed.data.groupChatUrl !== undefined ? { groupChatUrl: parsed.data.groupChatUrl } : {}),
      ...(parsed.data.currentOffer !== undefined ? { currentOffer: parsed.data.currentOffer } : {}),
      ...(parsed.data.expectedOwnershipPercent !== undefined ? { expectedOwnershipPercent: parsed.data.expectedOwnershipPercent == null ? null : new Prisma.Decimal(parsed.data.expectedOwnershipPercent) } : {}),
      ...(parsed.data.evaluationValue !== undefined ? { evaluationValue: parsed.data.evaluationValue == null ? null : new Prisma.Decimal(parsed.data.evaluationValue) } : {}),
      ...(parsed.data.evaluationCurrency !== undefined ? { evaluationCurrency: parsed.data.evaluationCurrency } : {}),
      ...(parsed.data.evaluationBasis !== undefined ? { evaluationBasis: parsed.data.evaluationBasis } : {}),
      ...(parsed.data.liveOpsCadence !== undefined ? { liveOpsCadence: parsed.data.liveOpsCadence } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      passReason: nextStatus === "PASS" ? passReason : null,
      ...(nextStatus === "INTERESTED" && before.status !== "INTERESTED" ? { creatorInterestedAt: new Date() } : {}),
      ...(nextStatus === "GROUP_CHAT_CREATED" && before.status !== "GROUP_CHAT_CREATED" ? { groupChatName: `RADON x ${before.game.title}`, groupChatCreatedAt: new Date() } : {}),
      ...(nextStatus === "GROUP_CHAT_CREATED" && before.status !== "GROUP_CHAT_CREATED" ? { submittedAt: null, handoffSharedAt: null } : {}),
      ...(nextStatus === "SUBMITTED" && before.status !== "SUBMITTED" ? { submittedAt: new Date(), handoffSharedAt: new Date() } : {})
    };

    const updated = await db.$transaction(async (tx) => {
      const result = await tx.scoutLead.update({ where: { id: leadId }, data, include: { game: true, evidence: { orderBy: { createdAt: "desc" }, include: { mediaObject: { select: { id: true, contentType: true, bytes: true, status: true } } } }, assignedTo: { select: { id: true, name: true, username: true } } } });
      await tx.auditLog.create({ data: { actorUserId: identity.id, action: "scouting.lead.updated", targetType: "scout_lead", targetId: leadId, reason: parsed.data.reason, before: auditSnapshot(before), after: auditSnapshot(result), outcome: "SUCCESS" } });
      return result;
    });
    return jsonWithBigInt({ lead: updated }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return accessErrorResponse(error); }
}
