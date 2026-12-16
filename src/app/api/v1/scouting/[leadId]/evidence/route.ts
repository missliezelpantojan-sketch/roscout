import { createHash, randomUUID } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getServerEnv } from "@/lib/env";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { jsonWithBigInt } from "@/lib/json";
import { z } from "zod";

export const runtime = "nodejs";
const screenshotTypes = new Map([
  ["image/png", { extension: "png", signature: [137, 80, 78, 71, 13, 10, 26, 10] }],
  ["image/jpeg", { extension: "jpg", signature: [255, 216, 255] }],
  ["image/webp", { extension: "webp", signature: [82, 73, 70, 70] }]
]);
const kindSchema = z.enum(["OVERVIEW_BENCHMARK_DAILY", "OVERVIEW_BENCHMARK_7_DAY", "ACQUISITIONS_OVERALL", "ACQUISITIONS_HOME_RECOMMENDATIONS", "ENGAGEMENT_HOURLY", "ENGAGEMENT_AVERAGE_SESSION", "RETENTION_FULL", "RETENTION_D1", "RETENTION_D7", "RETENTION_D30", "REVENUE_HOURLY", "REVENUE_ARPDAU", "CREATOR_REWARDS", "DEMOGRAPHICS"]);

export async function POST(request: Request, context: { params: Promise<{ leadId: string }> }) {
  let client: S3Client | null = null;
  let storageKey: string | null = null;
  try {
    const identity = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const { leadId } = await context.params;
    const db = getPrisma();
    const lead = await db.scoutLead.findUnique({ where: { id: leadId }, select: { id: true, status: true, game: { select: { title: true } } } });
    if (!lead) return Response.json({ error: "Scouting record not found." }, { status: 404 });
    if (["SUBMITTED", "UNDER_REVIEW", "LIVEOPS_ACTIVE", "PASS"].includes(lead.status)) return Response.json({ error: "The packet is locked. Return it to the group-chat stage with an audited status change before editing screenshots." }, { status: 409 });

    const form = await request.formData();
    const parsed = z.object({
      kind: kindSchema,
      screenshotTakenAt: z.string().datetime({ offset: true }),
      readableConfirmed: z.literal("true"),
      currentConfirmed: z.literal("true"),
      consentConfirmed: z.literal("true"),
      reason: z.string().trim().min(5).max(500),
      note: z.string().trim().max(1000).optional()
    }).safeParse({
      kind: form.get("kind"),
      screenshotTakenAt: form.get("screenshotTakenAt"),
      readableConfirmed: form.get("readableConfirmed"),
      currentConfirmed: form.get("currentConfirmed"),
      consentConfirmed: form.get("consentConfirmed"),
      reason: form.get("reason"),
      note: form.get("note") || undefined
    });
    if (!parsed.success) return Response.json({ error: "Select an analytics section, capture date, and confirm the screenshot is readable, current, and creator-authorized. Include an audit reason." }, { status: 400 });
    const screenshotTakenAt = new Date(parsed.data.screenshotTakenAt);
    if (screenshotTakenAt > new Date()) return Response.json({ error: "The screenshot capture date cannot be in the future." }, { status: 400 });
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > 10 * 1024 * 1024) return Response.json({ error: "Choose a screenshot between 1 byte and 10 MB." }, { status: 400 });
    const type = screenshotTypes.get(file.type);
    if (!type) return Response.json({ error: "Screenshots must be PNG, JPEG, or WebP images." }, { status: 415 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const validMagic = type.signature.every((byte, index) => bytes[index] === byte) && (file.type !== "image/webp" || bytes.toString("ascii", 8, 12) === "WEBP");
    if (!validMagic) return Response.json({ error: "The screenshot content does not match its file type." }, { status: 415 });

    const env = getServerEnv();
    if (!env.S3_ENDPOINT || !env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) return Response.json({ error: "Private screenshot storage is not configured." }, { status: 503 });
    const id = randomUUID();
    storageKey = `media/${identity.id}/scouting/${lead.id}/${id}.${type.extension}`;
    client = new S3Client({ endpoint: env.S3_ENDPOINT, region: env.S3_REGION, forcePathStyle: env.S3_FORCE_PATH_STYLE === "true", credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } });
    await client.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey, Body: bytes, ContentType: file.type, CacheControl: "private, max-age=300", Metadata: { owner: identity.id, lead: lead.id } }));
    const evidence = await db.$transaction(async (tx) => {
      const media = await tx.mediaObject.create({ data: { id, ownerUserId: identity.id, storageKey: storageKey!, contentType: file.type, bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex"), status: "READY" } });
      const saved = await tx.scoutEvidence.create({ data: { scoutLeadId: lead.id, kind: parsed.data.kind, mediaObjectId: media.id, uploadedById: identity.id, screenshotTakenAt, readableConfirmed: true, currentConfirmed: true, consentConfirmed: true, note: parsed.data.note } });
      await tx.auditLog.create({ data: { actorUserId: identity.id, action: "scouting.evidence.uploaded", targetType: "scout_lead", targetId: lead.id, reason: parsed.data.reason, after: { evidenceId: saved.id, kind: saved.kind, mediaId: media.id, sha256: media.sha256 }, outcome: "SUCCESS" } });
      return saved;
    });
    return jsonWithBigInt({ evidence: { id: evidence.id, kind: evidence.kind, mediaObjectId: evidence.mediaObjectId, screenshotTakenAt: evidence.screenshotTakenAt, createdAt: evidence.createdAt } }, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (client && storageKey) await client.send(new DeleteObjectCommand({ Bucket: getServerEnv().S3_BUCKET, Key: storageKey })).catch(() => undefined);
    return accessErrorResponse(error);
  } finally { client?.destroy(); }
}
