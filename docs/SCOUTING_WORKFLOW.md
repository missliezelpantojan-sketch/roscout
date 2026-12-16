# Scouting and LiveOps handoff

The scouting pipeline is a private, staff-only workspace for taking a qualified public Roblox opportunity from research to an internal LiveOps review. Access requires an OWNER or ADMIN account, MFA, and recent step-up verification. Each record is unique per discovered game and every change is recorded in the audit log with a reason.

## Terms

- **LiveOps** means ongoing game operations and updates, generally weekly or every other week.
- **Eval** is an internal estimate of the value of 100% of the game, in USD or Robux, based on owner-provided revenue evidence and potential revenue. It is not a guaranteed offer or an automatically calculated valuation.
- **GC** means the scout adds the interested creator and RADON representatives to a group chat named `RADON x (Game Name)`, then shares the game link and analytics. The app records the group chat and handoff; it does not impersonate a user or create/send Discord messages without a Discord integration.

## Workflow

`New → Researching → Contacted → Creator interested → Team requested GC → Group chat created → Submitted → Under review → LiveOps active`

The record can be marked **Pass** for already-in-contact, duplicate submission, closed ticket, removed ticket, ineligible game, no response, or another documented reason. A duplicate game cannot create a second record. A submission cannot advance while the fit checks are uncertain, the group chat is missing, the deal terms are blank, the analytics packet is incomplete, or the scout has not confirmed the handoff.

The expected ownership field is limited to 0–50%. The team guidance is 20–30% generally and up to 50% only for substantial LiveOps responsibilities; all terms remain negotiable. The Eval amount is a separate 100% estimate with its currency and basis recorded.

## Fit and contact research

Scouts review direct-copy/clone risk, modded content, known DMCA/infringement flags, low-effort production, and signs of artificial statistics. A scout records a clear check only after review. Unknowns remain in **Needs human review**. RoScout does not infer the creator's identity from a username or publicly visible statistics.

Discord handles and URLs are entered manually from a creator-shared or otherwise official public source. The source link is retained for staff review. Do not guess the identity, enumerate private servers, or collect contact details without a business need.

## Required Creator Dashboard screenshots

For each item, upload a full-page PNG, JPEG, or WebP screenshot, record its capture date, and confirm it is readable, current, and authorized by the creator. More than one screenshot per item is allowed for the available benchmark snapshots. Private screenshots are stored in the configured S3-compatible bucket and can be viewed only by staff with recent step-up verification.

1. Overview → Benchmarks: daily, including all available snapshots and comparisons.
2. Overview → Benchmarks: 7-day average.
3. Acquisitions → Overall.
4. Acquisitions → Home Recommendations.
5. Engagement → Hourly Engagement.
6. Engagement → Average Session Time.
7. Retention: full page.
8. Retention: D1.
9. Retention: D7.
10. Retention: D30.
11. Revenue → Hourly Revenue.
12. Revenue → ARPDAU.
13. Creator Rewards.
14. Demographics: full page.

RoScout does not log into Creator Dashboard, request Roblox passwords or cookies, or manufacture private analytics. The screenshots are owner-provided, sensitive deal evidence; the uploader must have permission to store and share them for the review. The app records consent, capture date, readability and currentness attestations. The final human reviewer remains responsible for checking the screenshot itself.

## Local account setup

Registration is disabled until the service has PostgreSQL, Redis, valid `BETTER_AUTH_SECRET` and `OTP_PEPPER` values, and a real Resend API key plus verified `EMAIL_FROM` sender. `/api/v1/health/ready` returns the status of each dependency and the missing configuration variable names. RoScout deliberately does not create local demo accounts or print verification codes to logs.

The local full-stack setup in `docker-compose.yml` also needs Docker Desktop and a configured `.env`. The database migration must be applied before the first account registration. Profile images and scouting screenshots need the private S3-compatible storage service from Compose or an operator-managed equivalent.

## External references

- Scout process reference: <https://scout.marzdevelops.win/>
- Creator Exchange research pages: <https://creatorexchange.io/>
- RoScout public game data and authorized RoTrends feed are described separately in `ROTRENDS_SOURCE.md`. External analytics are not copied into RoScout as first-party Roblox data.
