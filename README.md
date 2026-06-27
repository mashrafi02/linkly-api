# Linkly API

The backend for **Linkly** — a link shortener with click analytics, QR codes, password-protected links, expiry/click limits, and paid plans via Stripe. Built with [NestJS](https://nestjs.com), PostgreSQL, and Redis. Pairs with the [linkly-web](../linkly-web) frontend, but is a plain REST API and can be driven by anything.

## Features

- **Short links** — auto-generated or custom slugs, optional title, password protection, expiry date, click limits
- **Redirects** — fast public `GET /r/:slug` resolution backed by a Redis cache, with async click logging so redirects aren't blocked by analytics writes
- **Analytics** — per-link breakdowns by date, country, device, browser, OS, and referrer, with plan-based history retention
- **QR codes** — PNG/SVG generation per link
- **Auth** — email/password with JWT (7-day expiry), bcrypt password hashing
- **Billing** — Stripe subscriptions (Pro/Business plans), webhook-driven plan upgrades/downgrades
- **Plan-gated features** — free/pro/business feature matrix (link limits, password protection, expiry, click limits, analytics retention, QR formats) enforced server-side
- **Scheduled cleanup** — hourly cron job purges expired/over-limit links
- **Rate limiting** — per-route throttling (tighter on auth and redirect endpoints), aware of `X-Forwarded-For` behind a proxy

## Tech stack

| Layer | Choice |
|---|---|
| Framework | [NestJS 11](https://nestjs.com) on Express |
| Language | TypeScript 5 |
| Database | PostgreSQL via [TypeORM](https://typeorm.io) |
| Cache / queue | Redis via [ioredis](https://github.com/redis/ioredis) — link cache, click counters, and an async click-processing queue (`BRPOP`) |
| Auth | `@nestjs/jwt` + Passport JWT strategy, `bcryptjs` for password hashing |
| Validation | `class-validator` / `class-transformer` via a global `ValidationPipe` |
| Payments | [Stripe](https://stripe.com) (subscriptions + webhooks) |
| Geo / device data | `geoip-lite` (IP → country/city), `ua-parser-js` (user agent → device/browser/OS) |
| QR codes | `qrcode` |
| Security | `helmet`, CORS allow-list, `@nestjs/throttler` rate limiting |
| Scheduling | `@nestjs/schedule` (cron) |
| Testing | Jest + Supertest |

## Architecture

```
src/
├── main.ts                  # Bootstrap: helmet, compression, CORS, global ValidationPipe, raw body for Stripe webhooks
├── app.module.ts             # Wires all feature modules together
├── health.controller.ts      # GET /health — DB + Redis connectivity check
├── data-source.ts            # TypeORM DataSource (used by the migration CLI)
│
├── auth/                     # Register, login, JWT issuing/verification, @CurrentUser() decorator
├── users/                    # User entity (id, email, passwordHash, plan, stripeCustomerId)
├── links/                    # Link CRUD, slug generation, QR codes, plan enforcement, expired-link cleanup cron
├── clicks/                   # Click entity + background worker that drains the Redis click queue into Postgres
├── redirect/                 # Public GET /r/:slug resolution + password verification
├── analytics/                # Click aggregation queries (by date/country/device/browser/OS/referrer)
├── billing/                  # Stripe subscription create/cancel/status + webhook handler
├── redis/                    # Global Redis client provider + cache/queue helpers
└── common/                   # Plan feature matrix, global exception filter, proxy-aware throttle guard
```

### Request flow: visiting a short link

1. `GET /r/:slug` — checked against the Redis cache first, falling back to Postgres on a miss
2. Expiry / click-limit / active checks happen before redirecting
3. If password-protected, the API returns a signal the frontend uses to show a password gate (`POST /r/:slug/verify` exchanges the password for the real destination URL)
4. The click is pushed onto a Redis queue and the request returns immediately — a separate worker (`ClickWorkerService`) pops events off the queue, enriches them with GeoIP + user-agent parsing, and writes them to Postgres asynchronously

### Request flow: creating a link / upgrading a plan

- `POST /links` checks the caller's plan against the feature matrix in `common/constants/plan-features.ts` (max links, password protection, expiry, click limits) before writing
- `POST /billing/subscribe` creates/reuses a Stripe customer and subscription, returning a `clientSecret` for the frontend to confirm payment with Stripe Elements; the actual plan change happens later, when Stripe's webhook (`POST /billing/webhook`) confirms the subscription is active

## API routes

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | — | DB + Redis status |
| POST | `/auth/register` | — | Rate-limited (5/min) |
| POST | `/auth/login` | — | Rate-limited (10/min) |
| GET | `/auth/me` | JWT | Current user |
| POST | `/links` | JWT | Create a short link |
| GET | `/links` | JWT | List the caller's links |
| GET | `/links/:id` | JWT | Link detail |
| PATCH | `/links/:id` | JWT | Update a link |
| DELETE | `/links/:id` | JWT | Delete a link |
| GET | `/links/:id/qr` | JWT | `?format=png\|svg&size=100-1000` |
| GET | `/analytics/:linkId` | JWT | `?from=&to=` ISO dates, defaults to last 30 days |
| POST | `/billing/subscribe` | JWT | Body: `{ plan: 'pro' \| 'business' }` |
| GET | `/billing/status` | JWT | Current subscription status |
| POST | `/billing/cancel` | JWT | Cancel at period end |
| POST | `/billing/webhook` | Stripe signature | Subscription lifecycle events |
| GET | `/r/:slug` | — | Public redirect. Rate-limited (200/min) |
| POST | `/r/:slug/verify` | — | Password check for protected links. Rate-limited (10/min) |

JWT auth is a standard `Authorization: Bearer <token>` header.

## Data model

- **users** — `id`, `email` (unique), `passwordHash`, `plan` (`free` \| `pro` \| `business`), `stripeCustomerId`, `createdAt`
- **links** — `id`, `userId` (FK → users, cascade delete), `slug` (unique), `originalUrl`, `title`, `passwordHash`, `expiresAt`, `clickLimit`, `isActive`, `createdAt`
- **clicks** — `id`, `linkId` (FK → links, cascade delete), `clickedAt`, `country`, `city`, `device`, `browser`, `os`, `referrer`, `utmSource`, `utmMedium`, `utmCampaign`

## Prerequisites

- Node.js 20+
- [pnpm](https://pnpm.io)
- PostgreSQL (local install or Docker)
- Redis (local install or Docker)
- A Stripe account if you want billing to work end-to-end (test mode keys are fine for local dev)

## Setup

```bash
pnpm install
cp .env.example .env
```

Fill in `.env` — see the table below. None of these values are committed; `.env` is git-ignored.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` / `production` |
| `PORT` | HTTP port (default `4000`) |
| `DATABASE_URL` | Full Postgres connection string — **or** set the individual fields below |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME` | Alternative to `DATABASE_URL` |
| `REDIS_URL` | Full Redis connection string — **or** set `REDIS_HOST`/`REDIS_PORT` below |
| `REDIS_HOST`, `REDIS_PORT` | Alternative to `REDIS_URL` |
| `BASE_URL` | Public base URL of this API — embedded in generated QR codes |
| `JWT_SECRET` | Secret used to sign/verify JWTs — use a long random value, never reuse the example |
| `FRONTEND_URL` | Comma-separated list of allowed CORS origins (your frontend's URL(s)) |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (from the Stripe CLI or dashboard webhook config) |
| `STRIPE_PRO_PRICE_ID` | Stripe Price ID for the Pro plan |
| `STRIPE_BUSINESS_PRICE_ID` | Stripe Price ID for the Business plan |

Run database migrations, then start the dev server:

```bash
pnpm run migration:run
pnpm run start:dev
```

The API listens on `http://localhost:4000` (or `PORT`) by default.

## Scripts

| Command | Purpose |
|---|---|
| `pnpm run start:dev` | Dev server with file-watch reload |
| `pnpm run start:debug` | Dev server with the Node inspector attached |
| `pnpm run build` | Compile to `dist/` |
| `pnpm run start:prod` | Run the compiled build (`node dist/main`) |
| `pnpm run lint` | ESLint with autofix |
| `pnpm run format` | Prettier |
| `pnpm test` | Unit tests (Jest) |
| `pnpm run test:watch` / `test:cov` | Watch mode / coverage |
| `pnpm run test:e2e` | End-to-end tests |
| `pnpm run migration:generate` | Generate a TypeORM migration from entity changes |
| `pnpm run migration:run` | Apply pending migrations |
| `pnpm run migration:revert` | Roll back the last migration |

## Deployment

A multi-stage `Dockerfile` builds with pnpm and runs `node dist/main.js` from a slim Alpine image, exposing port `4000`. `render.yaml` configures this as a Docker web service on [Render](https://render.com), with `DATABASE_URL`, `REDIS_URL`, `FRONTEND_URL`, `BASE_URL`, and the Stripe keys marked as secrets to be set manually in the Render dashboard (`JWT_SECRET` is auto-generated by Render). Adapt `render.yaml` or the Dockerfile directly for other hosts.

```bash
docker build -t linkly-api .
docker run -p 4000:4000 --env-file .env linkly-api
```

## License

`UNLICENSED` (see `package.json`) — private, not licensed for reuse.
