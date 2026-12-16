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

See [docs/IMPLEMENTATION_CHECKLIST.md](docs/IMPLEMENTATION_CHECKLIST.md) for the staged build and acceptance gates. This project is not production-ready until the release gates and operator-provided deployment configuration are complete.
