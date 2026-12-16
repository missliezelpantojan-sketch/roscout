# RoScout implementation checklist

This checklist follows the dependency order in Master Production Blueprint v5.0. A feature is checked only after its server behavior, persistence, permissions, failure behavior and tests work. The supplied screenshot is a layout reference; its sample data is not copied.

## Phase 0 — Repository audit

- [x] Inspect the supplied GitHub repository and verify its branches, files, and commit history.
- [x] Confirm the repository is empty and has no existing framework, database, integration, or user data to preserve.
- [x] Extract the blueprint requirements and inspect its opportunity-card reference.
- [x] Write this staged checklist before implementation changes.

## Phase 1 — Production foundation

- [x] Establish the web app, shared API schemas, and service boundaries.
- [x] Add PostgreSQL schema and versioned migrations, foreign keys, uniqueness, and query indexes.
- [x] Add Redis/BullMQ worker and scheduler as an independent process, plus health and heartbeat endpoints.
- [x] Add environment validation, structured redacted logs, secure headers, readiness/liveness checks, and local/CI run instructions.
- [ ] Run a clean install and apply migrations to a configured database. The local production build and schema validation pass; this checkout has no database service or deployment environment.

## Phase 2 — Accounts and owner security

- [x] Registration with username, email, password, confirmation, and versioned Terms acceptance.
- [x] Six-digit email verification with hashed challenge storage, expiry, one-time use, attempt limits, resend cooldown, enumeration-safe responses, and abuse throttles.
- [x] Secure password hashing; login/logout; reset/recovery; server-managed secure cookies; session listing and revoke-all.
- [x] Optional authenticator MFA, backup codes, and step-up checks for privileged actions.
- [x] Owner bootstrap only after verified `davislyhubest@gmail.com`, with atomic single-owner constraint and append-only audit record.
- [x] Profile, login/security history, account deletion, profile-image upload, and account APIs.

## Phase 3 — Discovery and provenance

- [ ] Verify every Roblox route against current official documentation and record stable/experimental/undocumented status.
- [x] Keep public discovery usable without user Roblox credentials where a route permits it.
- [x] Add isolated adapters, category/query packs, canonical universe/place deduplication, and bounded response validation.
- [x] Add the separately permission-gated RoTrends feed, metric provenance, rate limits, caching, and source attribution.
- [x] Persist original title, creator, real thumbnail URL, source, per-field observation time, data freshness, CCU/visits/favorites only when returned.
- [x] Apply configurable deterministic exclusions before the qualified feed; uncertain classification stays hidden for human review.
- [x] Calculate separate potential and confidence scores from persisted evidence and versioned weights; explain each factor.
- [x] Implement responsive opportunity cards and research views with truthful unknown/stale states.

## Phase 4 — Scanner reliability

- [x] Persist scanner state and scan runs; implement STOPPED/STARTING/RUNNING/PAUSING/STOPPING/DEGRADED/ERROR transitions.
- [x] Make start/stop/pause/resume idempotent; prevent duplicate schedules and leases.
- [x] Persist queue jobs; add heartbeat, bounded retries, exponential backoff with jitter, Retry-After handling, concurrency limits, caching, and dead-letter records.
- [ ] Demonstrate continued operation across browser closure and web process restart when deployed with Redis and PostgreSQL.
- [ ] Exercise 429, timeout, 5xx, malformed-provider response, and recovery paths.

## Phase 5 — User workflows

- [x] Persistent user-isolated watchlists with notes and folders, duplicate prevention, and observation history.
- [x] Dashboard, discovery filters, notifications, activity, settings, and profile photo handling.
- [ ] Confirm every control calls a server operation, persists its result, and shows actionable errors.
- [ ] Test responsive desktop/tablet/mobile behavior and authorization boundaries.

## Phase 6 — Seller verification and marketplace

- [x] Separate account verification, Roblox username lookup consent, specific-experience control, and seller eligibility.
- [ ] Use only supported public identity/control challenges and evidence; Roblox username alone is insufficient.
- [ ] Automatically approve only unambiguous evidence; route uncertain claims to human review and reject insufficient evidence.
- [x] Implement verification lifecycle, evidence trail, appeals, listing drafts/edit/submit/review/archive/remove, and expiry handling.
- [ ] Enforce verified-seller publishing on the server/API and test direct-request bypass attempts.

## Phase 7 — Administration and policy

- [x] Separate protected owner/admin surfaces with permission checks on every action.
- [x] Implement user inspection, security events, kick/session revocation, temporary suspension, ban/unban, seller review, reports, appeals, and moderation history.
- [x] Require a reason and step-up MFA for privileged mutations; append all outcomes to immutable audit records.
- [ ] Protect owner from ordinary admin moderation or demotion; enforce one owner server-side.
- [x] Version Terms, Privacy, Cookie, Seller, listing, and community policies; record acceptance/version/time.

## Phase 8 — Integrations and operations

- [x] Integration center with honest per-provider status, test, update, rotate, disconnect, usage, and error reporting.
- [x] Encrypt server-held credentials and never return them to browser code or logs.
- [ ] Configure real transactional email, object storage, monitoring, HTTPS/domain, and provider budgets before claiming connection.
- [ ] Add encrypted automated backups, restore procedure and a tested restore rehearsal.
- [ ] Document runbooks for provider outage, stuck worker, secret rotation, admin recovery, and data deletion.

## Phase 9 — Release gates

- [ ] Run end-to-end acceptance flows for registration, real email delivery, verification, login/logout, reset, owner/MFA, discovery, exclusions, scoring, provenance, watchlist, seller gate, admin permissions, scanner restart, 429 behavior, and backup restoration.
- [ ] Run security checks for IDOR, CSRF, XSS, brute force, OTP guessing, privilege escalation, upload validation, and credential leakage.
- [ ] Complete accessibility, responsive, production build, migration, CI, and operational checks.
- [ ] Obtain operator credentials, legal entity/jurisdiction details, and deployment/domain access; publish only after the operator's legal and production review.
- [ ] Report completed features, test evidence, security findings, and unresolved external limitations without claiming unverified behavior.

## Phase 10 — Scouting and LiveOps handoff

- [x] Add the private staff scouting pipeline, persisted lead stages, duplicate-game guard, pass reasons, and audit reasons.
- [x] Add the five manual fit checks; uncertain clone, modded, infringement, production-quality, or artificial-statistics claims stay in human review.
- [x] Add public-source contact notes, creator Discord fields, creator-interest tracking, and the required `RADON x (Game Name)` group-chat title.
- [x] Add current offer, expected ownership percentage, weekly/bi-weekly LiveOps cadence, and a separate 100%-value Eval estimate in USD or Robux.
- [x] Add all 14 required dashboard screenshot categories, creator-permission/readability/currentness attestations, private object storage, and MFA/step-up access.
- [x] Require a complete evidence packet, clear fit checks, deal terms, created group chat, and recorded handoff before submission to LiveOps review.
- [ ] Apply the scouting migration to a real database and exercise lead creation, every stage, duplicate/pass paths, private uploads, staff access boundaries, and complete submission end to end.
- [ ] Connect an approved Discord integration only if the operator wants RoScout to create group chats or send handoff messages. Current workflow is intentionally manual and records the scout's actions.

## External configuration required for live launch

- [ ] Hosted PostgreSQL and Redis URLs with backup/recovery capability.
- [ ] Transactional email provider account, verified sender domain, and server API key.
- [ ] Configure Docker Desktop for local services or hosted PostgreSQL, Redis, and S3-compatible storage for the deployed app; set real auth secrets and sender credentials in the deployment secret manager.
- [ ] HTTPS domain and deployment platform with separate worker support.
- [ ] Object storage and encryption key/KMS for uploads and integration secrets.
- [ ] Optional AI provider credentials and model/data-retention policy.
- [ ] Operator legal identity, jurisdiction, policy contact, and legal review.
- [ ] Owner enrollment with authenticator MFA after email verification.
