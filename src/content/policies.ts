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
    content: `DRAFT — requires the RoScout operator to complete the business/contact details and obtain qualified legal review before public launch.\n\n1. The service. RoScout provides game research, public-data observations, developer and opportunity comparisons, scouting workflows, and creator-provided evidence handling. It is independent and is not affiliated with, endorsed by, or operated by Roblox Corporation.\n\n2. Limited access license. Subject to these Terms, the operator grants you a personal, limited, revocable, non-exclusive, non-transferable right to use the RoScout website through its provided interface. This license does not grant access to internal services, credentials, source code, databases, or private staff tools.\n\n3. No unauthorized client or extraction. Unless the operator gives prior written permission, you may not access or use RoScout through an outside or third-party client, bot, script, crawler, scraper, agent, browser extension, or automated data-extraction tool. You may not reverse engineer, probe, bypass authentication or rate limits, copy or bulk-download the interface or data, resell or redistribute RoScout content, or build a competing service from it. Normal browser use of the published website is permitted. Any documented public API and its separate license, if offered, controls its own use.\n\n4. Source data and attribution. RoScout may display data from Roblox public surfaces, third-party analytics providers, and information submitted with creator permission. Each provider's terms and source attribution apply independently. RoScout does not grant you rights to third-party data, and your use must not exceed the rights RoScout actually holds. Data can be delayed, estimated, incomplete, or unavailable. Do not remove source labels, timestamps, or estimate disclaimers.\n\n5. Estimates and limitations. Scores, ranks derived from RoScout's observed dataset, trend indicators, and any provider estimates are informational research aids only. They are not verified revenue, valuation, investment, legal, ownership, safety, or performance advice and are not guarantees. Private analytics must be supplied by an authorized creator. A public profile, screenshot, Discord link, or username alone does not prove identity, ownership, or authority to sell or partner.\n\n6. Scouting and user content. You must have permission to submit private analytics and must not submit passwords, Roblox session cookies, authentication codes, personal data unrelated to the research, or material you do not have rights to share. You retain your rights in submitted content and grant RoScout only the limited permission needed to store, review, and share it with the stated scouting reviewers. Do not impersonate, harass, spam, misrepresent offers, or contact people deceptively.\n\n7. Accounts and enforcement. Keep your credentials secure and provide accurate account information. We may rate-limit, suspend, remove content, or terminate access for security, abuse, provider restrictions, or breach of these Terms. You may stop using RoScout and request account deletion through Settings, subject to legal and security retention requirements.\n\n8. Third-party services and transactions. Roblox, analytics providers, email services, and other linked services are operated by their respective owners under their terms. RoScout does not broker or guarantee a purchase, payment, escrow, ownership transfer, or partnership. Verify all parties and terms independently.\n\n9. Changes, warranty, and liability. The service is provided as available. To the extent allowed by applicable law, RoScout disclaims implied warranties and is not liable for indirect or consequential loss arising from reliance on data or service interruptions. Nothing in these Terms limits rights that cannot legally be waived. Material changes will be posted with a new version and users may be asked to accept them before continuing.\n\n10. Contact, governing law, and effective date. Before publication, the operator must insert its legal name, contact address, support email, jurisdiction, dispute process, effective date, and any required consumer-rights language. This document is a draft, not legal advice or a substitute for counsel.`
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
