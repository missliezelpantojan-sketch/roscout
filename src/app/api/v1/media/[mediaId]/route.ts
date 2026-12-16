import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getServerEnv } from "@/lib/env";
import { getPrisma } from "@/lib/prisma";
import { accessErrorResponse, requireIdentity, requirePrivilegedIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ mediaId: string }> }) {
  try {
    const identity = await requireIdentity(request.headers);
    const { mediaId } = await context.params;
    const db = getPrisma();
    const media = await db.mediaObject.findFirst({ where: { id: mediaId, status: "READY" } });
    if (!media) return Response.json({ error: "Image not found." }, { status: 404 });
    const scoutScreenshot = await db.scoutEvidence.findFirst({ where: { mediaObjectId: media.id }, select: { id: true } });
    if (scoutScreenshot) await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    else if (media.ownerUserId !== identity.id) return Response.json({ error: "Image not found." }, { status: 404 });
    const env = getServerEnv();
    if (!env.S3_ENDPOINT || !env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) return Response.json({ error: "Profile image storage is unavailable." }, { status: 503 });
    const client = new S3Client({ endpoint: env.S3_ENDPOINT, region: env.S3_REGION, forcePathStyle: env.S3_FORCE_PATH_STYLE === "true", credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } });
    try {
      const result = await client.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: media.storageKey }));
      if (!result.Body) return Response.json({ error: "Image content is unavailable." }, { status: 404 });
      const bytes = Buffer.from(await result.Body.transformToByteArray());
      return new Response(bytes, { headers: { "content-type": media.contentType, "content-length": String(bytes.byteLength), "cache-control": "private, max-age=300", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } });
    } finally { client.destroy(); }
  } catch (error) { return accessErrorResponse(error); }
}
