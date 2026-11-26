# Lead Pulse

A small internal tool for Kynhood's business-development team to track local businesses, brands and partners they want to bring onto KYN — and to answer one question well: **which prospect do I need to contact next, and what did we last discuss?**

Built as a TypeScript microservice application. **Each of the five apps is an independent project** with its own `package.json`, dependencies, configuration, error handling, validation, logging and tests. They share no code and talk only over HTTP; each backend service owns its own collections in one MongoDB Atlas database.

```text
lead-pulse/
├─ web/                 React + Vite + Redux Toolkit (RTK Query) + Tailwind
├─ api-gateway/         NestJS – routing, auth, rate limits, proxy
├─ identity-service/    NestJS – users, invites, sessions
├─ lead-service/        NestJS – leads, dashboard, board, overview, outbox
├─ activity-service/    NestJS – timeline
└─ docs/                PRD, system design, and API & database design documents
```

## Contents

1. [Quick start](#quick-start)
2. [Documentation](#documentation)
3. [What it does](#what-it-does)
4. [Architecture](#architecture)
5. [Service communication](#service-communication)
6. [Authentication & authorisation](#authentication--authorisation)
7. [Database design](#database-design)
8. [Engineering practices (per service)](#engineering-practices-per-service)
9. [Observability](#observability)
10. [Testing](#testing)
11. [Inside a service](#inside-a-service)
12. [Configuration reference](#configuration-reference)
13. [Troubleshooting](#troubleshooting)
14. [AI tools used](#ai-tools-used)

---

## Quick start

Takes about 5 minutes. You need **Node.js 20.11+** (22 LTS recommended) and **npm 10+**. Docker and a local MongoDB are not needed; the services use a shared MongoDB Atlas database.

### 1. Clone the repository

```bash
git clone https://github.com/lalitendraswamy/lead-pulse.git
cd lead-pulse
```

### 2. Paste the `.env` values from the zip

Each backend service reads its settings from its own `.env` file. The values contain secrets, so they are **not in the repository**: each service's `.env` holds only a comment saying where its values come from. The values are in the zip file shared with this submission:

```text
lead-pulse-env-files/
├── .env.activityservice
├── .env.apigateway
├── .env.identityservice
└── .env.leadservice
```

Open each file from the zip, copy its whole contents, and paste them into the matching `.env` in the repository, replacing the comment that's there:

| From the zip (`lead-pulse-env-files/`) | Paste into              |
| -------------------------------------- | ----------------------- |
| `.env.identityservice`                 | `identity-service/.env` |
| `.env.leadservice`                     | `lead-service/.env`     |
| `.env.activityservice`                 | `activity-service/.env` |
| `.env.apigateway`                      | `api-gateway/.env`      |

The `web` app needs no `.env`.

> Save each file as exactly `.env` (on Windows, check that the editor didn't add `.txt`). If a value is missing, that service stops at start-up with a message naming the setting it couldn't read.

### 3. Install dependencies

From the repository root:

```bash
npm install           # installs the root helper (concurrently)
npm run install:all   # installs node_modules in all five apps
```

### 4. Start everything

```bash
npm run dev
```

This starts all five apps in one terminal, each with a coloured log prefix (`identity`, `lead`, `activity`, `gateway`, `web`). Wait until the `web` line shows the Vite URL, then open **http://localhost:5173**. Use `localhost`, not `127.0.0.1`, or the login won't survive a page reload.

### 5. Log in

Log in as the seeded Manager:

- **Email:** `manager@kynhood.com`
- **Password:** the `SEED_MANAGER_PASSWORD` value in `identity-service/.env`

Every page opens on the **Company overview**. To try other roles, sign up at `/signup` with any `@kynhood.com` address: you land as an Employee unless the Manager has pre-assigned a role for that email under **Team & access**.

| App              | URL                                    |
| ---------------- | -------------------------------------- |
| Web app          | http://localhost:5173                  |
| API gateway      | http://localhost:3000/api/v1           |
| identity-service | http://127.0.0.1:3001 (localhost only) |
| lead-service     | http://127.0.0.1:3002 (localhost only) |
| activity-service | http://127.0.0.1:3003 (localhost only) |

Stop everything with **Ctrl+C**. To run one app on its own, run `npm run dev` inside its folder.

### Demo walkthrough

1. Log in as the Manager → **Team & access** → _Pre-assign role_: `priya@kynhood.com` → Sales Rep.
2. Log out, **Create an account** as `priya@kynhood.com` → you land directly as a Sales Rep.
3. **+ New lead**: "Anna Nagar Bakery", area Anna Nagar, interests _Deals & offers_ + _Event promotion_, follow-up tomorrow, note "wants to promote weekend offers". It appears under **Upcoming** on Follow-ups and in _New lead_ on the Board.
4. Open the lead → **Log activity** (Call, "Owner keen, wants pricing") → **Change stage** to _Interested_ with a new date. The timeline shows the call and, a second later, the system's stage-change entry.
5. Sign up as `meera@kynhood.com` (no invite) → lands as an **Employee** and sees only the Company overview, with no contact details.
6. As the Manager, add a second Rep to the lead, move it to _Lost_ (a reason is required), then **Reopen** it — a Rep cannot.

---

## Documentation

The `docs/` folder at the repository root has the detailed design documents this build follows:

| Document                                                | What it covers                                                                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| [Product requirements (PRD)](docs/prd_doc.md)           | The problem, users and roles, features, business rules and scope                                                                  |
| [System design architecture](docs/system_design_doc.md) | Services and their responsibilities, how they communicate, key request flows, security, observability, reliability and trade-offs |
| [API & database design](docs/api_db_design_doc.md)      | Every endpoint with requests, responses and errors; the access and refresh token flow; collections, indexes and the ER diagram    |

This README is the short version: how to run the app, and a summary of the architecture, communication and database design.

## What it does

| Role                                     | Can do                                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Employee** (default for every sign-up) | Company overview only: counts by stage, area, interest, won this month. Never sees contacts or individual leads.                                                   |
| **Sales Rep**                            | Reads every lead; works (edit, log activity, change stage) only leads they are assigned to. Creates leads (assigned to themselves).                                |
| **Manager**                              | Everything: assigns/removes Reps (a lead can have several), reopens Won/Lost leads, archives leads, pre-assigns roles to emails, changes roles, deactivates users. |

Key rules, enforced on the server:

- A lead is **overdue** when its next follow-up date is before today **in IST** and its stage is active.
- Active stages (New lead, Contacted, Interested, Meeting scheduled) move freely and need a follow-up date that is not in the past. **Won** / **Lost** clear it; **Lost** needs a reason. Only a Manager reopens.
- Activities (Call, Meeting, Email, WhatsApp) are **append-only**; stage, assignment, reopen and archive changes are logged automatically.
- Concurrent edits are caught with optimistic locking (`version`), returning `409 CONFLICT` instead of silently overwriting.
- Nothing is hard-deleted: leads are archived, users deactivated, invites cancelled.

Screens: Login, Sign-up, Follow-ups (Overdue / Due today / Upcoming 7 days), Leads list (filters, search, sort, pagination), Board (drag to change stage), Lead detail (timeline, log activity, stage / reopen / assign / archive), Lead form, Company overview, Team & access.

---

## Architecture

```mermaid
flowchart TB
  web["web · React + Vite + Redux Toolkit<br/>:5173"]
  gw["api-gateway · NestJS :3000<br/>JWT verify · role check · rate limit · CORS · request ID"]
  id["identity-service :3001<br/>users · roles · invites · sessions"]
  lead["lead-service :3002<br/>leads · stages · dashboard · outbox"]
  act["activity-service :3003<br/>timeline"]
  db[("MongoDB Atlas · database: leadpulse<br/>collections owned per service")]

  web -->|"HTTP /api/v1 · Bearer access token"| gw
  gw -->|"REST + internal token"| id
  gw -->|"REST + internal token"| lead
  gw -->|"REST + internal token"| act
  lead -->|"sync: are these active Reps?"| id
  act -->|"sync: may this user work the lead? / update summary"| lead
  lead -. "async: outbox events" .-> act
  id --> db
  lead --> db
  act --> db
```

| App                  | Owns                                 | Responsibilities                                                                                                                                                                                                                               |
| -------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **web**              | UI                                   | Screens above; talks only to the gateway (the Vite dev server proxies `/api`).                                                                                                                                                                 |
| **api-gateway**      | no data                              | Single public entry point. Verifies the RS256 access token with the public key, coarse role checks per route, rate limits, CORS, request IDs; swaps the user token for a 60-second internal token and proxies. Blocks every `/internal` route. |
| **identity-service** | `users`, `invites`, `refresh_tokens` | Sign-up (domain allowlist, pre-assigned roles), login, token issue/refresh/rotation, Team actions, Manager seed.                                                                                                                               |
| **lead-service**     | `leads`, `outbox`                    | Lead rules, assignment checks, follow-up dashboard, list, board, overview, outbox dispatcher.                                                                                                                                                  |
| **activity-service** | `activities`                         | Logging interactions, ingesting lead events into the timeline, cursor-paged timeline.                                                                                                                                                          |

**Independent services.** There is no shared package and no workspace. Each service carries its own copy of the small building blocks it needs — error filter, validation pipe, config loader, internal-token guard, HTTP client, logging/metrics/tracing setup — in its `src/common/` folder, so it can be built, tested, versioned and deployed on its own. The only contracts between services are the HTTP APIs and the event envelope described below.

**Why three services, not two:** the timeline is append-only, grows much faster than leads, and is written by people and by system events. Giving it its own service keeps lead-service focused on rules and makes the stage-change → timeline flow a real cross-service flow.

**Why one database:** one Atlas setup keeps the app easy to run. Each collection has exactly one owning service (it registers the only Mongoose model for it); no service reads another's collections or uses `$lookup` across them. Any service can move to its own database later by changing only its `MONGO_URI`.

---

## Service communication

- **External:** browser → gateway only, JSON over HTTP under `/api/v1`. Routing by prefix: `/auth`, `/users`, `/invites` → identity; `/leads`, `/dashboard`, `/overview` → lead; `/leads/:id/activities` → activity.
- **Internal (synchronous REST):** routes under `/internal/...`, never forwarded by the gateway, each accepting only named callers.

| Caller → callee                                             | When                                                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| lead → identity `GET /internal/users?ids=`                  | Assigning Reps: each must be an active Sales Rep or Manager                                             |
| activity → lead `GET /internal/leads/:id/access`            | Before logging/reading activity: may this user work the lead?                                           |
| activity → lead `POST /internal/leads/:id/activity-summary` | After logging: update the lead's latest activity and optional follow-up date (idempotent on activityId) |
| lead → activity `POST /internal/events`                     | **Asynchronous**, via the transactional outbox                                                          |

- **Transactional outbox (instead of a broker):** every evented lead change (`lead.created`, `lead.stage_changed`, `lead.reopened`, `lead.assignees_changed`, `lead.archived`) writes the lead and an outbox record in **one MongoDB transaction**. A dispatcher polls every 2 s, leases a record atomically and POSTs it to activity-service, which stores it with a unique `sourceEventId`, so redelivery never duplicates. Failures back off exponentially (2 s → 5 min) and become `FAILED` after 10 attempts. This gives at-least-once delivery and survives activity-service being down, with no extra infrastructure; moving to RabbitMQ/Kafka later means replacing one HTTP call with a publish.
- **No call cycles:** synchronous calls only go lead → identity and activity → lead; the only lead → activity path is the async outbox.
- **Resilience:** 3 s timeout on every internal call, GETs retried twice with backoff (writes never blindly retried); downstream failures become `503 UPSTREAM_UNAVAILABLE` with the request ID.

---

## Authentication & authorisation

| Token          | Format                                                                                                 | Lifetime                              | Where it lives                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Access token   | JWT **RS256**, signed by identity-service; claims `sub`, `role`, `name`, `jti`, `iss`, `aud`           | 15 min                                | Browser memory only (never localStorage); sent as `Authorization: Bearer`                                                          |
| Refresh token  | 32 random bytes, opaque                                                                                | 7 days, sliding; 30-day cap per login | `lp_refresh` cookie: `HttpOnly; SameSite=Strict; Path=/api/v1/auth` (+ `Secure` behind HTTPS). Only its **SHA-256 hash** is stored |
| Internal token | JWT HS256 (`INTERNAL_JWT_SECRET`) with `iss`/`aud` service names, user `sub`/`role`/`name`, request ID | 60 s                                  | Gateway → service and service → service                                                                                            |

- **Rotation with reuse detection:** every refresh issues a new token in the same family (one family per login/device) and marks the old one rotated with a single conditional update. Presenting an already-rotated token means it was copied → **every session of that user is revoked** (`REFRESH_REUSED`). The web app sends one refresh at a time, so parallel requests never cause a false alarm.
- **Revocation:** logout ends this device's family; _log out all_ ends every family; a role change or deactivation ends every session, so the new role applies at the next refresh (≤ 15 min).
- **Two-layer authorisation:** the gateway checks the token and the route's allowed roles; each service re-checks its data rules (assignment for writes, Manager-only actions, Employees get `404` for any lead). A forged or misrouted internal request still fails.
- **Other protections:** argon2id password hashing; login rate limit 5/min per IP, sign-up 20/hour per IP, 100 req/min per user; helmet headers; CORS allow-list; refresh/logout require the `X-Requested-With: lead-pulse` header (CSRF); unknown body fields rejected (blocks `{"$gt": ""}` operator injection); 100 KB body limit; ObjectIds validated before queries; services bind to `127.0.0.1`; secrets never in git (each `.env` in the repository is a placeholder); production errors never leak internals.
- **Known limitation:** email ownership is not verified (out of scope), so a pre-assigned role goes to whoever registers that email first.

---

## Database design

One database, `leadpulse`, six collections, each owned by one service.

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "has sessions"
  invites |o--o| users : "accepted as"
  users }o--o{ leads : "assigned (assignees[].userId)"
  leads ||--o{ activities : "timeline (leadId)"
  leads ||--o{ outbox : "events (leadId)"
  outbox ||--|{ activities : "eventId = sourceEventId"
  users ||--o{ activities : "actor.userId"
```

| Collection (owner)          | Key fields                                                                                                                                                                                                                                                                       | Indexes                                                                                                                                                                                                                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users` (identity)          | `name`, `email` (lower-case), `passwordHash` (argon2id, never selected), `role`, `status`, `inviteId`, `isSeed`, `lastLoginAt`                                                                                                                                                   | `{email}` unique · `{role, status, name}`                                                                                                                                                                                                                                             |
| `invites` (identity)        | `email`, `role` (Rep/Manager), `status` (PENDING/ACCEPTED/CANCELLED), `invitedBy {userId,name}`, `acceptedUserId`                                                                                                                                                                | `{email}` unique **partial on PENDING** · `{status, createdAt}`                                                                                                                                                                                                                       |
| `refresh_tokens` (identity) | `userId`, `familyId`, `tokenHash`, `expiresAt`, `familyExpiresAt`, `rotatedAt`, `replacedByHash`, `revokedAt`, `revokeReason`                                                                                                                                                    | `{tokenHash}` unique · `{userId, revokedAt}` · `{familyId}` · **TTL** on `familyExpiresAt`                                                                                                                                                                                            |
| `leads` (lead)              | `businessName`(+`Lower`), `area`(+`areaKey`), `city`, `contact {name, phone(+91…), email}`, `interests[]`, `stage`, `isClosed`, `nextFollowUpDate` (`YYYY-MM-DD` IST), `lostReason`, `closedAt`, `assignees[{userId,name}]`, `createdBy`, `lastActivity`, `archived*`, `version` | dashboard `{archived, isClosed, nextFollowUpDate}` · Rep dashboard `{assignees.userId, archived, isClosed, nextFollowUpDate}` · board `{archived, stage, updatedAt}` · search `{archived, businessNameLower}` · `{archived, areaKey}` · `{archived, interests}` · `{stage, closedAt}` |
| `outbox` (lead)             | `eventId` (UUID), `type`, `leadId`, `payload`, `status`, `attempts`, `nextAttemptAt`, `lockedUntil`, `lastError`, `sentAt`                                                                                                                                                       | `{eventId}` unique · `{status, nextAttemptAt}` · **TTL** 7 days on `sentAt`                                                                                                                                                                                                           |
| `activities` (activity)     | `leadId`, `kind` (PERSON/SYSTEM), `type`, `summary`, `occurredAt`, `actor {userId,name}`, `meta`, `nextFollowUpDateSet`, `sourceEventId`                                                                                                                                         | timeline cursor `{leadId, occurredAt, _id}` · `{sourceEventId}` unique partial · `{actor.userId, occurredAt}`                                                                                                                                                                         |

Design decisions:

- **Follow-up dates are `YYYY-MM-DD` strings in IST**, not Dates: string order is date order, so "overdue" is a plain `nextFollowUpDate < todayIST`, with no timezone maths in queries.
- **Embedded snapshots** (`assignees[].name`, `lastActivity`) let lists, the board and the dashboard render from one query, with no calls to other services on reads.
- **Append-only timeline**, enforced at the model layer (update/delete middleware throws) and in the repository (insert/read only).
- **Transactions** for user + invite on sign-up, and lead + outbox record on every evented change (Atlas clusters are replica sets, so transactions are available).
- Mongoose schemas use `strict: "throw"`, so an unexpected field fails loudly.

---

## Engineering practices (per service)

Applied **inside every service**, each on its own:

| Practice           | What each service has                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Code structure** | `src/main.ts` + `instrument.ts` (tracing first), `app.module.ts`, `config/` (env schema), feature modules with `controller` (HTTP + DTOs) → `service` (business rules, no HTTP/Mongoose types) → `repository` (all queries), `schemas/`, `dto/`, mappers, `clients/` for typed calls to other services, and `common/` for its own cross-cutting code. Business rules (lead rules, refresh-token rotation, event mapping, gateway route table) are pure functions unit-tested without a database. |
| **Error handling** | A global exception filter turns every error into `{ error: { code, message, details?, requestId } }`; Mongo duplicate keys and optimistic-lock failures → `CONFLICT`, cast errors → `VALIDATION_FAILED`; internals never leak outside development. Calls to other services have timeouts, retries for reads, and map failures to `UPSTREAM_UNAVAILABLE`.                                                                                                                                         |
| **Validation**     | class-validator DTOs with `whitelist` + `forbidNonWhitelisted` (unknown fields rejected), an ObjectId param pipe, phone/email normalisation, and business-rule checks in the service layer. The web app mirrors the checks in its forms and shows server field errors next to inputs.                                                                                                                                                                                                            |
| **Configuration**  | Its own `.env`, validated by a zod schema at startup; a missing or malformed value stops the service with a message naming each bad key.                                                                                                                                                                                                                                                                                                                                                         |
| **Testing**        | Its own Jest (web: Vitest) setup: unit tests in `src/**/*.spec.ts`; integration tests in `test/*.int-spec.ts` (HTTP through the real Nest app against an in-memory MongoDB replica set, other services replaced by fakes).                                                                                                                                                                                                                                                                       |
| **Tooling**        | Its own `tsconfig.json`, ESLint and Prettier configs, and `npm run lint / typecheck / test / build`.                                                                                                                                                                                                                                                                                                                                                                                             |

Error codes: `VALIDATION_FAILED`, `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `REFRESH_INVALID`, `REFRESH_REUSED`, `NOT_PERMITTED`, `EMAIL_DOMAIN_NOT_ALLOWED`, `ACCOUNT_DEACTIVATED`, `NOT_FOUND`, `CONFLICT`, `RULE_VIOLATION`, `RATE_LIMITED`, `UPSTREAM_UNAVAILABLE`, `INTERNAL`.

---

## Observability

- **Request ID:** the gateway accepts or creates `X-Request-Id`, forwards it on every hop (including internal calls), and returns it on every response and error body.
- **Logs:** structured JSON via `nestjs-pino` (pretty in development), one line per request plus business events (`lead.created`, `user.role_changed`, outbox failures). Every line carries `service`, the request ID, and OpenTelemetry `trace_id` / `span_id`. Authorization headers, cookies, passwords, tokens, emails and phones are redacted.
- **Traces:** OpenTelemetry Node SDK with HTTP, Express and MongoDB auto-instrumentation in all four backend apps; W3C `traceparent` propagates across services, including outbox deliveries. Set `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` in a service's `.env` to export to a local Jaeger (the Jaeger all-in-one binary runs natively on Windows).
- **Metrics:** `GET /metrics` on every app (Prometheus format): `http_requests_total`, `http_request_duration_seconds`, `downstream_request_duration_seconds`, `outbox_pending`, `outbox_delivered_total`, `outbox_failed_total`, `leads_created_total`, `lead_stage_changes_total`, `activities_logged_total`, plus Node process metrics.
- **Health:** `/health/live` and `/health/ready` (Mongo ping) per service; the gateway's readiness checks all three services.

---

## Testing

Inside any app folder:

```bash
npm test           # unit tests (no database or network needed)
npm run test:int   # integration tests over HTTP against an in-memory MongoDB replica set (identity, lead, activity)
npm run typecheck  # TypeScript, tests included
npm run lint       # ESLint
```

From the root, `npm test`, `npm run test:int` and `npm run lint` run the same in every app. The first `test:int` run downloads a MongoDB binary (~100 MB) once.

| App              | Unit tests cover                                                                                                     | Integration tests cover                                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| identity-service | refresh-token rotation, reuse detection, 30-day cap, race handling; error mapping; validation helpers; normalisation | login cookie flags, domain allowlist, field errors, pre-assigned role on sign-up, refresh rotation + reuse, Manager-only routes, no user enumeration                    |
| lead-service     | stage / reopen / assignee / version rules; outbox backoff and dispatcher; IST dates; error mapping; normalisation    | create + validation, Rep vs Manager permissions, stale version → 409, Lost reason, reopen, multiple Reps, dashboard, overview privacy, internal routes, outbox delivery |
| activity-service | event → timeline mapping; IST dates; error mapping; normalisation                                                    | idempotent event ingest, permission checks, invalid input, cursor pagination                                                                                            |
| api-gateway      | route/role table, internal routes blocked; error mapping                                                             | — (proxy behaviour exercised against a fake upstream during development)                                                                                                |
| web              | auth slice, role-based navigation, form validation, error mapping, timeline text                                     | —                                                                                                                                                                       |

---

## Inside a service

lead-service shown; the others follow the same layout.

```text
lead-service/
├─ package.json  tsconfig.json  eslint.config.mjs  .prettierrc  jest.config.js  jest.int.config.js
├─ .env                      placeholder in git; real values come from the zip
├─ src/
│  ├─ main.ts / instrument.ts      tracing first, then Nest
│  ├─ app.module.ts                wiring
│  ├─ config/config.ts             env schema
│  ├─ leads/                       controller · service · lead-queries.service · repository ·
│  │                               lead.rules (+spec) · schema · mapper · dto/
│  ├─ outbox/                      schema · repository · dispatcher (+spec)
│  ├─ clients/                     typed clients for identity-service and activity-service
│  └─ common/                      this service's errors, validation, config loader, internal auth,
│                                  HTTP client, logging, metrics, tracing (+specs)
└─ test/leads.int-spec.ts
```

The root `package.json` holds convenience scripts only (`install:all`, `dev`, `test`, `test:int`, `lint`); no app depends on it.

---

## Configuration reference

Each backend app reads its own `.env`. The repository holds a placeholder; the real values come from the zip. The important keys:

| Key                                                                        | Apps                              | Purpose                                                         |
| -------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------- |
| `MONGO_URI`, `MONGO_DB_NAME`                                               | identity, lead, activity          | Atlas connection; all use database `leadpulse`                  |
| `INTERNAL_JWT_SECRET`                                                      | identity, lead, activity, gateway | Shared HS256 secret for internal tokens (same value everywhere) |
| `JWT_PRIVATE_KEY_B64`                                                      | identity                          | RS256 private key (base64 PEM) – signs access tokens            |
| `JWT_PUBLIC_KEY_B64`                                                       | identity, gateway                 | RS256 public key – verifies access tokens                       |
| `ALLOWED_EMAIL_DOMAINS`                                                    | identity                          | Sign-up allowlist (default `kynhood.com`)                       |
| `SEED_MANAGER_NAME / _EMAIL / _PASSWORD`                                   | identity                          | The single seeded Manager                                       |
| `COOKIE_SECURE`                                                            | identity                          | `true` behind HTTPS                                             |
| `*_SERVICE_URL`                                                            | gateway, lead, activity           | Where to reach other services                                   |
| `CORS_ORIGIN`                                                              | gateway                           | Allowed browser origin(s)                                       |
| `RATE_LIMIT_PER_MINUTE`, `LOGIN_LIMIT_PER_MINUTE`, `SIGNUP_LIMIT_PER_HOUR` | gateway                           | Rate limits                                                     |
| `OUTBOX_POLL_MS`, `OUTBOX_BATCH_SIZE`                                      | lead                              | Outbox dispatcher                                               |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                                              | all backend                       | Optional trace export                                           |
| `VITE_API_BASE_URL`                                                        | web                               | Default `/api/v1` (proxied by Vite)                             |

---

## Troubleshooting

| Symptom                                        | Fix                                                                                                                                          |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| A service exits with `Invalid configuration …` | That app's `.env` still has the placeholder or was only partly pasted: paste its contents from the zip again.                                |
| `401` on every request after login             | `JWT_PUBLIC_KEY_B64` in api-gateway must match identity-service's; `INTERNAL_JWT_SECRET` must be identical in all four backend `.env` files. |
| `MongoServerSelectionError` / timeouts         | The Atlas cluster can't be reached from your network: check the internet connection, or try another network if a firewall blocks port 27017. |
| Logged out on every reload                     | Open the app via `http://localhost:5173` (not `127.0.0.1`) so the cookie stays same-site.                                                    |
| `503 UPSTREAM_UNAVAILABLE`                     | One service is not running; check its coloured log prefix in the `npm run dev` output.                                                       |
| Port already in use                            | Change `PORT` in that app's `.env` and the matching `*_SERVICE_URL` elsewhere.                                                               |

---

## AI tools used

- **Claude (Anthropic) — Claude Opus 5.5**, in the Claude app: idea validation and PRD, system design architecture, API & database design (including the ER diagram), implementation of all services and the web app, tests, and this README.
- **Google Stitch**: UI reference designs for the screens (used for layout and visual direction; the build follows the API & DB design scope only).
