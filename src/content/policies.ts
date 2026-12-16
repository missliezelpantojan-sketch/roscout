import "server-only";
import { createHash } from "node:crypto";
import { getPrisma } from "@/lib/prisma";
import { CURRENT_POLICY_VERSIONS } from "@/content/policy-versions";

export { CURRENT_POLICY_VERSIONS } from "@/content/policy-versions";

export const POLICIES = [
  {
    type: "TERMS" as const,
    version: CURRENT_POLICY_VERSIONS.TERMS,
    title: "Terms of Service",
    content: `DRAFT — requires review by the RoScout operator and local counsel before public launch.\n\nRoScout provides research tools about Roblox experiences using public and, when authorized, creator-provided information. Scores and classifications are analytical estimates, not investment advice, valuations, income forecasts, endorsements, or guarantees. Public data may be delayed or unavailable. AI analysis may be wrong.\n\nRoScout is not affiliated with Roblox and does not process payment, escrow, ownership transfer, or purchase transactions. A listing or verification does not guarantee legal ownership, transfer authority, absence of disputes, or a completed deal. Do not submit Roblox passwords, browser cookies, session tokens, or recovery codes.\n\nUsers may not impersonate creators, submit false ownership claims, evade moderation, upload unlawful content, or abuse the service. RoScout may restrict accounts or content under its moderation rules. Appeal and contact procedures, operator identity, jurisdiction, and effective date must be completed before publication.`
  },
  {
    type: "PRIVACY" as const,
    version: CURRENT_POLICY_VERSIONS.PRIVACY,
    title: "Privacy Notice",
    content: `DRAFT — requires the actual operator, hosting providers, retention periods, jurisdiction, data rights, cross-border transfers, and legal review before public launch.\n\nRoScout may process account email, username, password hash, email verification and session records, saved games, user activity, profile media, seller evidence, integration metadata, and security logs. Public game information is collected from its attributed sources. RoScout does not request Roblox passwords or session cookies.\n\nConfigured processors may include hosting, PostgreSQL, Redis, email delivery, object storage, security monitoring, and optional AI analysis. AI providers are disabled until the operator configures one. Users should be able to request access, correction, export, and deletion through account settings or a published privacy contact. Exact retention schedules and legal exceptions must be filled in before launch.`
  },
  {
    type: "COOKIE" as const,
    version: CURRENT_POLICY_VERSIONS.COOKIE,
    title: "Cookie Notice",
    content: `DRAFT — requires review for the operator's jurisdictions before publication.\n\nRoScout uses an HttpOnly, Secure-in-production, SameSite session cookie for authentication and may use short-lived security or anti-abuse cookies. The application does not use browser storage for server secrets or provider credentials. Optional analytics cookies are not enabled by this build.`
  },
  {
    type: "SELLER_TERMS" as const,
    version: CURRENT_POLICY_VERSIONS.SELLER_TERMS,
    title: "Seller Terms",
    content: `DRAFT — requires legal review. Seller verification records only the checks RoScout actually performed. It is not a legal ownership opinion, transfer guarantee, buyer protection, valuation, or assurance that a game is free of claims. A Roblox username alone is not proof of authority. Sellers must provide truthful evidence and may not list an experience without control or permission. RoScout does not handle payment or transfer.`
  },
  {
    type: "LISTING_RULES" as const,
    version: CURRENT_POLICY_VERSIONS.LISTING_RULES,
    title: "Game Listing Rules",
    content: `DRAFT — requires legal review. Listings must accurately identify the experience, creator and seller relationship. False claims, stolen media, off-platform payment claims presented as RoScout guarantees, prohibited content, and attempts to bypass verification are not allowed. Only a currently verified seller may publish; expired or revoked evidence suspends publication.`
  },
  {
    type: "COMMUNITY_RULES" as const,
    version: CURRENT_POLICY_VERSIONS.COMMUNITY_RULES,
    title: "Community and Moderation Rules",
    content: `DRAFT — requires legal review. Do not harass, impersonate, scam, dox, or submit knowingly false reports. Moderation actions include kick (revoke active RoScout sessions), temporary suspension, and ban (block RoScout access). Appeals are recorded and reviewed. These actions do not affect access to Roblox itself.`
  }
] as const;

export async function ensurePolicyDocuments(): Promise<void> {
  const db = getPrisma();
  for (const policy of POLICIES) {
    const contentHash = createHash("sha256").update(policy.content).digest("hex");
    await db.policyDocument.upsert({
      where: { type_version: { type: policy.type, version: policy.version } },
      create: { ...policy, contentHash, status: "DRAFT" },
      update: {}
    });
  }
}

export async function getPublishedPolicy(type: (typeof POLICIES)[number]["type"]) {
  const db = getPrisma();
  return db.policyDocument.findFirst({ where: { type, status: "PUBLISHED" }, orderBy: { effectiveAt: "desc" } });
}
