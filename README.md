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

The greenfield app includes account flows, policy versioning, discovery and research views, evidence-based scoring/exclusions, a Redis/BullMQ discovery worker, watchlists, seller claims/listings, moderation and appeals, an MFA-protected admin console, integration settings, health routes, and private profile image storage. See [docs/IMPLEMENTATION_CHECKLIST.md](docs/IMPLEMENTATION_CHECKLIST.md) for the feature and release gates.

Local validation currently covers TypeScript, ESLint, 11 unit tests, and a Next.js production build. Database-backed acceptance tests still require PostgreSQL, Redis, a real email sender, and object storage. The supplied GitHub repository was empty and this environment has no production deployment credentials, so this checkout is not deployed and is not production-ready. Roblox web discovery remains disabled until an operator reviews the exact source/purpose and enables the explicit policy gate.

## Local development

Use Node.js 22.12 or newer and pnpm 11. Start the local services with `docker compose up -d`, copy `.env.example` to `.env`, and set `BETTER_AUTH_SECRET` and `OTP_PEPPER` to independent random values of at least 32 characters. Keep the example PostgreSQL and Redis URLs aligned with the compose defaults. Email verification needs a real Resend key and verified sender; the app reports delivery as unavailable if it is not configured.

Run `pnpm install`, `pnpm db:deploy`, and `pnpm dev` for the web process. Start `pnpm worker` in a second terminal. `pnpm build` creates a standalone Next.js build, and `pnpm start` runs its standalone server. Profile image upload and stored integration credentials require the S3-compatible storage settings and a 32-byte base64 `INTEGRATION_ENCRYPTION_KEY`.

The `pnpm test` suite covers deterministic exclusions and score behavior. `pnpm typecheck`, `pnpm lint`, `pnpm exec prisma validate`, and `pnpm build` are the local code checks. A real migration and end-to-end service flow require the configured PostgreSQL, Redis, email, and storage services.
