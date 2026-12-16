import { createHash, randomUUID } from "node:crypto";
import { PutObjectCommand, S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getServerEnv } from "@/lib/env";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
const imageTypes = new Map([["image/png", { ext: "png", signature: [137, 80, 78, 71, 13, 10, 26, 10] }], ["image/jpeg", { ext: "jpg", signature: [255, 216, 255] }], ["image/webp", { ext: "webp", signature: [82, 73, 70, 70] }]]);

export async function POST(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const env = getServerEnv();
    if (!env.S3_ENDPOINT || !env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) return Response.json({ error: "Profile image storage has not been configured." }, { status: 503 });
    const form = await request.formData();
    const file = form.get("image");
    if (!(file instanceof File) || file.size < 1 || file.size > 3 * 1024 * 1024) return Response.json({ error: "Choose an image between 1 byte and 3 MB." }, { status: 400 });
    const type = imageTypes.get(file.type);
    if (!type) return Response.json({ error: "Upload a PNG, JPEG, or WebP image." }, { status: 415 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const validMagic = type.signature.every((byte, index) => bytes[index] === byte) && (file.type !== "image/webp" || bytes.toString("ascii", 8, 12) === "WEBP");
    if (!validMagic) return Response.json({ error: "The image contents do not match the declared file type." }, { status: 415 });
    const db = getPrisma();
    const before = await db.user.findUnique({ where: { id: identity.id }, select: { image: true } });
    const id = randomUUID();
    const storageKey = `media/${identity.id}/avatars/${id}.${type.ext}`;
    const client = new S3Client({ endpoint: env.S3_ENDPOINT, region: env.S3_REGION, forcePathStyle: env.S3_FORCE_PATH_STYLE === "true", credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } });
    try {
      await client.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey, Body: bytes, ContentType: file.type, CacheControl: "private, max-age=300", Metadata: { owner: identity.id } }));
      const media = await db.$transaction(async (tx) => {
        const created = await tx.mediaObject.create({ data: { id, ownerUserId: identity.id, storageKey, contentType: file.type, bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex"), status: "READY" } });
        await tx.user.update({ where: { id: identity.id }, data: { image: `/api/v1/media/${id}` } });
        await tx.activityEvent.create({ data: { userId: identity.id, eventType: "profile.avatar.updated", summary: "Updated your profile image.", objectType: "media", objectId: id } });
        return created;
      });
      const oldId = before?.image?.match(/^\/api\/v1\/media\/([0-9a-f-]+)$/i)?.[1];
      if (oldId && oldId !== media.id) {
        const old = await db.mediaObject.findFirst({ where: { id: oldId, ownerUserId: identity.id } });
        if (old) {
          await db.mediaObject.delete({ where: { id: old.id } });
          await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: old.storageKey })).catch(() => undefined);
        }
      }
      return Response.json({ image: `/api/v1/media/${media.id}` }, { status: 201 });
    } finally { client.destroy(); }
  } catch (error) { return accessErrorResponse(error); }
}
