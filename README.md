# RoScout

RoScout is being rebuilt as a production-oriented Roblox opportunity intelligence platform. The source repository supplied for this task was empty, so this checkout starts a greenfield implementation from the supplied v5.0 blueprint.

## Planned stack

- Next.js App Router and TypeScript for the responsive web app and versioned API routes
- PostgreSQL with Prisma migrations for durable shared product data
- Redis and BullMQ for persistent discovery jobs, independent of browser sessions
- Better Auth for server-managed account sessions, email verification/recovery and MFA
- Provider adapters for Roblox public data, transactional email, optional AI, and optional Discord alerts

No production provider is reported as connected until it has been configured and tested with real credentials. Private Roblox analytics and game ownership will never be inferred from public data.

## Current implementation state

The app includes account flows, policy versioning, discovery and research views, evidence-based scoring/exclusions, a Redis/BullMQ discovery worker, watchlists, seller claims/listings, moderation and appeals, an MFA-protected admin console, integration settings, health routes, private profile image storage, a separately gated RoTrends analytics feed, and a private scout-to-LiveOps pipeline with owner-authorized analytics evidence. See [docs/ROTRENDS_SOURCE.md](docs/ROTRENDS_SOURCE.md), [docs/SCOUTING_WORKFLOW.md](docs/SCOUTING_WORKFLOW.md), and [docs/IMPLEMENTATION_CHECKLIST.md](docs/IMPLEMENTATION_CHECKLIST.md).

Local validation covers TypeScript, ESLint, 20 unit tests, Prisma schema validation, and a Next.js production build. Database-backed acceptance tests still require PostgreSQL, Redis, a real email sender, and object storage. Registration now reports these dependencies through `/api/v1/health/ready`; it never creates a demo account or fakes an email code. This checkout is not deployed and cannot be called production-ready without production credentials and an operator-owned host. Roblox web discovery remains disabled until an operator reviews the exact source and purpose and enables the explicit policy gate.

## Local development

Use Node.js 22.12 or newer and pnpm 11. Copy `.env.example` to `.env`, then set `BETTER_AUTH_SECRET`, `OTP_PEPPER`, and `INTEGRATION_ENCRYPTION_KEY` to independent random values. Configure a real Resend key and verified sender before expecting verification email to arrive. The Resend test sender in the example is intentionally not deliverable.

Run `docker compose up -d --build` to start PostgreSQL, Redis, private MinIO storage, migrations, the web process, and the independent background worker. The site opens at `http://localhost:3000`. For a host-based development workflow, start only the infrastructure with `docker compose up -d postgres redis minio minio-init`, then run `pnpm install`, `pnpm db:deploy`, `pnpm dev`, and `pnpm worker` in separate terminals. `pnpm build` creates a standalone Next.js build; `pnpm start` runs it. Profile image upload and stored integration credentials need S3-compatible storage and a 32-byte base64 or 64-character hex `INTEGRATION_ENCRYPTION_KEY`.

## Production launch gates

This repository contains deployable web and worker images plus a local full-stack Compose topology. A real public launch still requires an operator-owned HTTPS domain and host, managed PostgreSQL and Redis with tested backups, a verified email sender and Resend key, private object storage, production secrets, monitoring, and legal review of the draft policies. Roblox web search remains separately gated as experimental. RoTrends data requires the operator's written permission to remain valid and a current source-policy review; its integration does not claim the source is a documented public API. The application does not report external systems as connected just because a credential field exists.

The `pnpm test` suite covers discovery-policy guards, deterministic exclusions, and score behavior. `pnpm typecheck`, `pnpm lint`, `pnpm exec prisma validate`, and `pnpm build` are the local code checks. A real migration and end-to-end service flow require the configured PostgreSQL, Redis, email, and storage services.
