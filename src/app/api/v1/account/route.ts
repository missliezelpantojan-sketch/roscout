import { z } from "zod";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getPrisma } from "@/lib/prisma";
import { getAuth } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { verifyPassword } from "@/lib/password";
import { accessErrorResponse, requireIdentity } from "@/lib/request-auth";

export const runtime = "nodejs";

const deleteSchema = z.object({ confirmationEmail: z.string().email().max(320), password: z.string().min(1).max(128) });
export async function DELETE(request: Request) {
  try {
    const identity = await requireIdentity(request.headers);
    const parsed = deleteSchema.safeParse(await request.json());
    if (!parsed.success || parsed.data.confirmationEmail.trim().toLowerCase() !== identity.email.toLowerCase()) return Response.json({ error: "Enter your account email and password to confirm deletion." }, { status: 400 });
    const db = getPrisma();
    const [owner, credential] = await Promise.all([
      db.platformOwner.findUnique({ where: { singletonKey: "owner" }, select: { userId: true } }),
      db.account.findFirst({ where: { userId: identity.id, providerId: "credential" }, select: { id: true, password: true } })
    ]);
    if (owner?.userId === identity.id) return Response.json({ error: "The platform owner account cannot be deleted through user self-service." }, { status: 403 });
    if (!credential?.password || !(await verifyPassword({ password: parsed.data.password, hash: credential.password }))) return Response.json({ error: "The current password is incorrect." }, { status: 403 });
    await getAuth().api.revokeSessions({ headers: request.headers });
    const media = await db.mediaObject.findMany({ where: { ownerUserId: identity.id }, select: { storageKey: true } });
    const env = getServerEnv();
    if (media.length && env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY) {
      const storage = new S3Client({ endpoint: env.S3_ENDPOINT, region: env.S3_REGION, forcePathStyle: env.S3_FORCE_PATH_STYLE === "true", credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } });
      const outcomes = await Promise.allSettled(media.map((item) => storage.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: item.storageKey }))));
      storage.destroy();
      if (outcomes.some((outcome) => outcome.status === "rejected")) return Response.json({ error: "Could not remove all profile media. Retry account deletion or contact support." }, { status: 503 });
    }
    await db.$transaction(async (tx) => {
      await tx.auditLog.create({ data: { actorUserId: identity.id, action: "account.self_deleted", targetType: "user", targetId: identity.id, reason: "User confirmed deletion with current password.", outcome: "SUCCESS" } });
      await tx.account.deleteMany({ where: { userId: identity.id } });
      await tx.twoFactor.deleteMany({ where: { userId: identity.id } });
      await tx.sellerProfile.deleteMany({ where: { userId: identity.id } });
      await tx.mediaObject.deleteMany({ where: { ownerUserId: identity.id } });
      await tx.watchlistEntry.deleteMany({ where: { userId: identity.id } });
      await tx.watchlistCollection.deleteMany({ where: { userId: identity.id } });
      await tx.notification.deleteMany({ where: { userId: identity.id } });
      await tx.activityEvent.deleteMany({ where: { userId: identity.id } });
      await tx.policyAcceptance.deleteMany({ where: { userId: identity.id } });
      await tx.roleAssignment.updateMany({ where: { userId: identity.id, revokedAt: null }, data: { revokedAt: new Date(), reason: "Account deleted by user." } });
      await tx.user.update({ where: { id: identity.id }, data: { status: "DELETED", email: `deleted+${identity.id}@example.invalid`, username: null, displayUsername: null, name: "Deleted account", image: null, termsAcceptedVersion: null, privacyAcceptedVersion: null, cookieAcceptedVersion: null } });
    });
    return Response.json({ success: true });
  } catch (error) { return accessErrorResponse(error); }
}
