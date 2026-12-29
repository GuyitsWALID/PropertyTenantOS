# Spec Delta

## Purpose
Defines deployment reliability, Neon Managed Auth migration compatibility, Next.js error and not-found boundaries, HTTP security headers, DAL authorization defense-in-depth, database performance indexes, and automated CI verification.

## ADDED Requirements

### Requirement: Auth-Provider-Aware Transactional Database Migrations
The system SHALL execute `scripts/migrate.mjs` cleanly under both local Better Auth and `PROPERTYOS_AUTH_PROVIDER=neon` configurations without requiring unused `BETTER_AUTH_*` secrets in Neon mode, and SHALL separate external Better Auth DDL from PropertyOS SQL migration transactions cleanly.

#### Scenario: Running migrations with Neon Managed Auth enabled
- **WHEN** `node scripts/migrate.mjs` runs against a fresh PostgreSQL database with `DATABASE_URL`, `PROPERTYOS_AUTH_PROVIDER=neon`, `NEON_AUTH_BASE_URL`, and `NEON_AUTH_COOKIE_SECRET` set and `BETTER_AUTH_URL`/`BETTER_AUTH_SECRET` unset
- **THEN** the command SHALL exit with code `0`, ensure the local `"user"` shadow table exists (`id`, `name`, `email`, `"emailVerified"`), and apply all `db/*.sql` migrations including `007-suite-upgrade.sql`.

#### Scenario: Gating Vercel build-time migrations to production
- **WHEN** the Vercel build command runs in a non-production environment (`VERCEL_ENV=preview` or `VERCEL_ENV=development`)
- **THEN** `scripts/vercel-build.mjs` SHALL skip `db:migrate` and execute only `next build`, running `db:migrate` automatically only when `VERCEL_ENV === 'production'`.

### Requirement: Next.js Runtime Error and Not-Found Boundaries
The system SHALL provide styled `app/error.jsx`, `app/global-error.jsx`, and `app/not-found.jsx` boundaries consistent with PropertyOS's design system so database outages, deploy-skew Server Action failures, or unknown routes offer clear recovery actions.

#### Scenario: Rendering styled fallback on unhandled route error or 404
- **WHEN** an unhandled error occurs inside `/` or a user visits an unknown route such as `/unknown-page`
- **THEN** Next.js SHALL render PropertyOS's styled error or 404 panel with a working Retry / Reload or Return to workspace button instead of a bare framework default screen.

### Requirement: HTTP Security Headers and DAL Defense-in-Depth
The system SHALL harden HTTP responses against clickjacking and MIME sniffing, enforce organization existence inside the Data Access Layer, mark server-only auth modules with `server-only`, support complete `@neon/auth` HTTP verbs, and allow configuring trusted origins via environment variables.

#### Scenario: Security headers emitted on public and authenticated routes
- **WHEN** a client requests `GET /sign-in` or `GET /`
- **THEN** the response SHALL omit `X-Powered-By` and include `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a baseline `Content-Security-Policy` including `frame-ancestors 'none'`.

#### Scenario: DAL enforces organization membership before portfolio writes
- **WHEN** `persistRecord`, `createCharge`, `deleteRecord`, `generateRentCharges`, `voidPayment`, `voidRentCharge`, or `endLease` is called for an owner without a `propertyos_organizations` row
- **THEN** `withPortfolioOwner` SHALL reject the write with a `PortfolioError` even if invoked outside `app/actions.js`.

#### Scenario: Complete cached auth route handler verbs
- **WHEN** `@neon/auth` is active and requests arrive on `/api/auth/[...path]` using `GET`, `POST`, `PUT`, `PATCH`, or `DELETE`
- **THEN** the route handler SHALL dispatch through a cached handler instance rather than rejecting `PUT`/`PATCH`/`DELETE` with `405`.

### Requirement: PostgreSQL Indexing, Query Timeouts, and Automated CI
The system SHALL index all high-frequency owner-scoped query paths, configure a PostgreSQL `statement_timeout` (`10000ms`), and enforce unit tests, PostgreSQL integration tests, and production Next.js builds in GitHub Actions CI.

#### Scenario: Indexed owner-scoped lookups across portfolio tables
- **WHEN** `db/007-suite-upgrade.sql` is applied to PostgreSQL 18
- **THEN** composite indexes SHALL exist on `(owner_id, created_at)` across all 7 portfolio tables, `(owner_id, "leaseId", month)` and `(owner_id, date)` on `propertyos_payments`, `(owner_id, month)` and active-rent partial unique index on `propertyos_charges`, and `(owner_id, status, priority)` on `propertyos_maintenance`.

#### Scenario: CI workflow verifies unit, database, and build gates
- **WHEN** a pull request or push runs `.github/workflows/ci.yml`
- **THEN** CI SHALL run `npm test`, `npm run build`, and `npm run test:postgres` (plus Neon-mode migration verification) against a PostgreSQL 18 service container.
