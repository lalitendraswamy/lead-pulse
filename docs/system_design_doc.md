# Lead Pulse — System Design Architecture

Nov 25, 2026 · @Lallu

## At a glance

Lead Pulse runs as five local apps: a React web app, a NestJS API gateway, and three NestJS services (identity, lead, activity), sharing one MongoDB database on Atlas in which each service owns its own collections. The browser talks only to the gateway; services call each other over REST, and lead changes reach the timeline asynchronously through an outbox.

&#91;embedded content: Lead Pulse architecture · 5 local apps, 1 database on Atlas\]

Solid arrows are synchronous REST calls; the dashed arrow is the outbox delivery from lead-service to activity-service. API routes and database schemas are covered in the separate API & DB design doc.

## Assignment requirements

Every mandatory requirement and evaluation area in the assignment maps to a specific part of this design.

| Requirement / evaluation area | How the architecture meets it | Section |
| --- | --- | --- |
| Microservices, at least two services | API gateway plus three domain services: identity, lead, activity | Services |
| TypeScript | Every app is TypeScript: NestJS backend, React + Vite frontend | Tech stack |
| MongoDB | One MongoDB database on Atlas, accessed with Mongoose; each service owns its own collections | Services |
| Simple React UI showing the main flow | React + Vite web app that talks only to the gateway | At a glance |
| Runs locally, no hosting | All five apps run on the local machine; only the database is on Atlas | Decisions |
| Architecture: split and communication | Split by data ownership; browser → gateway → services over REST; outbox for async timeline writes | Service communication |
| Engineering practice: error handling | Timeouts, retries, idempotent delivery, consistent errors, graceful degradation | Reliability |
| Security: authN, authZ, protections | JWT access + refresh tokens, role checks at gateway, assignment checks in services, internal service token, rate limits, helmet, CORS | Security |
| Observability: logs, traces, metrics across services | Request ID + OpenTelemetry trace context on every hop; structured logs, traces and Prometheus metrics per service | Observability |
| Database design | Collection ownership defined here; schemas and indexes in the API & DB doc | Services |

## Tech stack

One language end to end (TypeScript), and only tools that install with npm, so the app runs on a plain Windows machine without Docker.

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React + Vite + TypeScript | Fast dev server; talks only to the gateway |
| Backend services | NestJS (TypeScript), one Nest app per service | Modules, DI, guards, pipes and interceptors give a consistent structure in every service |
| Gateway | NestJS app with an HTTP proxy layer | Same framework as the services; one place for auth, rate limits and CORS |
| Database | One MongoDB database on Atlas, Mongoose ODM via `@nestjs/mongoose` | Required by the assignment; one connection string for every service |
| Auth | `@nestjs/jwt` (RS256 access tokens), argon2 password hashing | Gateway verifies tokens with a public key, without calling identity-service on every request |
| Logging | `nestjs-pino` (structured JSON logs) | Every line carries service, request ID and trace ID |
| Tracing | OpenTelemetry Node SDK with HTTP, Express and MongoDB auto-instrumentation | Traces cross every service hop with no manual plumbing |
| Metrics | `prom-client`, `/metrics` per service | Standard Prometheus format |
| Health | `@nestjs/terminus` | Liveness and readiness per service |
| Security middleware | helmet, `@nestjs/throttler`, CORS allowlist | Standard HTTP hardening and rate limiting |

## Services

Services are split by who owns the data: each service is the only one that reads or writes its own collections in the shared database, and others ask it over REST.

| App | Port | Owns | Responsibilities | Collections it owns |
| --- | --- | --- | --- | --- |
| web | 5173 | UI only | Screens from the PRD; talks only to the gateway | — |
| api-gateway | 3000 | No data | Single public entry point; verifies JWT, coarse role checks, rate limits, CORS, request ID, forwards to services | — |
| identity-service | 3001 | Users, roles, invites, sessions | Sign-up with domain allowlist and pre-assigned roles, login, token issue and refresh, Team screen actions, Manager seed | users, invites, refresh tokens |
| lead-service | 3002 | Leads, stages, assigned Reps, follow-up dates | Lead rules (BR-1 to BR-8), assignment checks, follow-up dashboard, list, board, company overview counts | leads, outbox |
| activity-service | 3003 | Timeline entries | Logging Call / Meeting / Email / WhatsApp, recording system entries, timeline reads | activities |

**Data ownership rules**

- All three services use **one MongoDB database, `leadpulse`, on Atlas**, through the same connection string.
- Every collection has **exactly one owning service**, the only one that reads or writes it. Ownership is enforced in code: each service registers only its own Mongoose models.
- No service queries another service's collections or uses `$lookup` across them; it asks the owning service over REST. When lead-service needs to know a user is an active Rep, it asks identity-service and may keep a small copy of the name for display.
- Collection fields and indexes are specified in the API & DB design doc.

**Why one database:** one Atlas setup and one connection string keep the app easy to run. The trade-off is weaker isolation than a database per service; the ownership rule makes up for it, and any service's collections can move to their own database later by changing only its connection string.

**Why three services and not two:** the activity timeline is append-only, grows much faster than leads, and is written both by people and by system events. Giving it its own service keeps lead-service focused on rules and makes the cross-service flow (stage change → timeline entry) a real, visible piece of the architecture.

## Service communication

All communication is REST over HTTP with JSON; asynchronous work (timeline entries caused by lead changes) uses a transactional outbox inside lead-service instead of a message broker.

**External traffic**

- The browser calls only the gateway, under `/api/v1/...`. Services are never exposed to the browser.
- The gateway routes by path prefix: `/auth`, `/users`, `/invites` → identity-service; `/leads`, `/dashboard`, `/overview` → lead-service; `/leads/:id/activities` → activity-service.
- Services listen on `127.0.0.1` only and reject any request without a valid internal token (see Security).

**Internal calls (service to service)**

| Caller → callee | When | Style |
| --- | --- | --- |
| lead-service → identity-service | Assigning Reps: check each user exists, is active and is a Rep or Manager | Sync REST, internal route |
| activity-service → lead-service | Before a person logs an activity: "may this user work on this lead?"; after: update the lead's latest-activity summary and optional next follow-up date | Sync REST, internal route |
| lead-service → activity-service | Stage change, Rep assignment change, reopen → a system timeline entry | Async, via outbox |

Internal routes live under `/internal/...` in each service, are never forwarded by the gateway, and are versioned with the shared types package so both sides compile against the same contract.

**Outbox instead of a broker**

1. When lead-service changes a lead's stage, it writes the lead update and an outbox record (`lead.stage_changed`, with an event ID) in **one MongoDB transaction**, so neither can exist without the other.
2. A background dispatcher in lead-service polls pending outbox records every 2 seconds and POSTs each to activity-service's internal events route.
3. activity-service stores the entry using the event ID as an idempotency key, so a retried delivery never creates a duplicate.
4. On success the record is marked sent; on failure it is retried with exponential backoff, and after 10 attempts it is marked failed and shows up in logs and metrics.

This gives at-least-once delivery and survives activity-service being down, without running RabbitMQ or Kafka locally. Moving to a broker later means replacing the dispatcher's HTTP call with a publish; nothing else changes.

**Avoiding call cycles:** sync calls only go lead → identity and activity → lead. The only lead → activity path is the async outbox, so no request can loop between services.

## Key request flows

Five flows exercise every service and both communication styles; each starts at the gateway with a request ID and a trace.

**Sign-up with a pre-assigned role**

1. Browser → gateway `POST /auth/signup` (public route, rate-limited).
2. Gateway → identity-service. It checks the email domain against the allowlist, looks up a pending invite for that email, creates the user with the invite's role (or Employee), marks the invite used, and returns tokens.

**Login and token refresh**

1. identity-service verifies the password and returns a 15-minute access token (body) and a 7-day refresh token (httpOnly cookie).
2. When the access token expires, the web app calls `POST /auth/refresh`; identity-service rotates the refresh token and issues a new access token carrying the user's current role.

**Create a lead**

1. Gateway verifies the JWT and that the role is Sales Rep or Manager, then forwards with an internal token carrying user ID and role.
2. lead-service validates the body and, if Reps other than the caller are assigned (Managers only), checks them with identity-service.
3. lead-service saves the lead and, if an initial note was given, an outbox record for it, in one transaction.
4. The dispatcher delivers the note to activity-service as the first timeline entry.

**Change a stage (sync + async)**

1. Gateway → lead-service `PATCH /leads/:id/stage`.
2. lead-service checks the caller is assigned (or a Manager), applies BR-2 to BR-4, and uses the lead's version number to reject a concurrent edit (BR-8).
3. The lead update and a `lead.stage_changed` outbox record commit together; the API responds immediately.
4. Within seconds the dispatcher delivers the event and the timeline shows the system entry.

**Log an activity**

1. Gateway → activity-service `POST /leads/:id/activities`.
2. activity-service asks lead-service whether the caller may work on the lead; if not, it returns "not permitted".
3. activity-service saves the entry, then calls lead-service to update the latest-activity summary and, if given, the next follow-up date.
4. If that second call fails, the entry stays saved, the error is logged, and the summary is corrected on the next successful call; the UI shows the timeline from activity-service, so nothing is lost.

## Security

Security is layered: the gateway authenticates and does coarse role checks, each service re-checks permissions on its own data, and services trust only the gateway and each other.

**Authentication**

- identity-service signs **access tokens with RS256** (private key held only by identity-service). Claims: user ID, role, token ID; lifetime 15 minutes.
- The gateway verifies tokens with the **public key**, so it never calls identity-service per request.
- **Refresh tokens** (7 days) are random values sent as an `httpOnly`, `SameSite=Strict` cookie scoped to `/api/v1/auth`. Only a hash is stored; each refresh rotates the token, and reuse of an old one revokes the whole session family.
- The web app keeps the access token in memory, never in localStorage.
- A role change or deactivation revokes the user's refresh tokens, so it takes effect within 15 minutes at most (stricter than the PRD's "next login").
- Passwords are hashed with argon2id.

**Authorisation**

| Layer | Checks |
| --- | --- |
| Gateway | Route needs a valid token; role allowed for that route (e.g. Employees reach only `/overview` and `/auth`) |
| lead-service | Assignment rules: caller is an assigned Rep or a Manager for writes; Managers only for reopen, assign, archive |
| activity-service | Asks lead-service whether the caller may work on the lead before writing |
| identity-service | Managers only for invites, role changes, deactivation; a Manager cannot demote themselves |

Each service enforces its own rules even though the gateway has already checked the role, so a misrouted or forged internal request still fails.

**Service-to-service trust**

- The gateway forwards a short-lived (60 s) **internal token** (HS256, shared `INTERNAL_JWT_SECRET`) carrying user ID, role and request ID. Services reject any request without it.
- Service-to-service calls carry the same kind of token with the calling service's name, so `/internal/...` routes accept only named services.
- Services bind to `127.0.0.1`, so only the gateway is reachable from outside the machine.

**Other protections**

- Rate limits: 5 login attempts per minute per IP and email, 20 sign-ups per hour per IP, 100 requests per minute per user overall.
- helmet security headers; CORS allows only the web app's origin, with credentials.
- Validation pipes with `whitelist` and `forbidNonWhitelisted`: unknown fields are rejected, which also blocks MongoDB operator injection such as `{"$gt": ""}`.
- Body size limit of 100 KB; IDs validated as ObjectIds before any query.
- Employees' responses never include contact fields, enforced in lead-service's response mapping, not just the UI.
- Secrets live in per-service `.env` files that are git-ignored; `.env.example` files document every key. All services share one Atlas connection string; the cluster has an IP access list. In production each service would get its own Atlas user limited to its collections.
- Errors never return stack traces or internal messages outside development mode.

## Observability

One user action can be followed across the gateway and every service it touches, through logs, a trace and metrics, using two IDs that travel on every hop.

**Correlation**

- The gateway accepts or creates an `x-request-id` and returns it on the response; the web app shows it in error messages so a reported problem can be found in the logs.
- OpenTelemetry propagates W3C `traceparent` headers automatically on every outgoing HTTP call, including outbox deliveries, so the async timeline write joins the original request's trace.
- A shared observability module in `packages/shared` sets up logging, tracing and metrics identically in all four backend apps.

**Logs**

- Structured JSON via `nestjs-pino`, one line per request plus business events (`lead.created`, `outbox.delivery_failed`).
- Every line carries `service`, `requestId`, `traceId`, `userId`, `route`, `status`, `durationMs`.
- Passwords, tokens, cookies, phone numbers and emails are redacted.
- Pretty-printed in the terminal during development, JSON otherwise; levels set by `LOG_LEVEL`.

**Traces**

- OpenTelemetry Node SDK with HTTP, Express and MongoDB auto-instrumentation, plus manual spans for business steps (`stage.change`, `outbox.dispatch`).
- Exporter chosen by config: **OTLP to Jaeger** when `OTEL_EXPORTER_OTLP_ENDPOINT` is set (Jaeger runs as a single native binary on Windows, no Docker), otherwise trace and span IDs still appear in every log line.

**Metrics** (`GET /metrics` on each service, Prometheus format)

| Metric | Type | Labels |
| --- | --- | --- |
| `http_requests_total` | Counter | service, method, route, status |
| `http_request_duration_seconds` | Histogram | service, method, route |
| `downstream_request_duration_seconds` | Histogram | target service, route, outcome |
| `outbox_pending`, `outbox_failed_total` | Gauge, Counter | event type |
| `leads_created_total`, `lead_stage_changes_total` | Counter | stage |
| Node default metrics (memory, event loop lag, GC) | Various | service |

A Prometheus binary can scrape all four endpoints with the `prometheus.yml` shipped in the repo; it is optional for running the app.

**Health:** each service exposes `/health/live` (process up) and `/health/ready` (Mongo reachable); the gateway's readiness also checks the three services.

## Reliability and error handling

Every internal call has a timeout, failures surface in one consistent error format (specified in the API doc), and a slow or down service degrades one feature instead of the whole app.

**Internal call policy**

- Timeout of 3 seconds on every service-to-service call.
- Up to 2 retries with backoff for reads only; writes are never blindly retried except outbox deliveries, which are idempotent.
- A downstream failure becomes `UPSTREAM_UNAVAILABLE` with the request ID, never a hang or a raw stack trace.

**Degradation**

| If this is down | What still works |
| --- | --- |
| activity-service | Leads, stages, dashboard; timeline shows "temporarily unavailable"; stage-change entries queue in the outbox |
| identity-service | Logged-in users keep working until their access token expires; sign-up, login and assigning Reps fail clearly |
| lead-service | Nothing lead-related; login and the Team screen still work |
| Atlas | Readiness checks fail and every service returns 503 |

**Consistency**

- Writes that must happen together (lead update + outbox record) use a MongoDB transaction; Atlas clusters are replica sets, so transactions are available.
- Concurrent edits on a lead are caught with a version number (optimistic locking), returning `CONFLICT`.
- Each service shuts down gracefully: stops accepting requests, finishes in-flight ones, and lets the outbox dispatcher finish its current batch.

## Decisions, trade-offs and risks

The biggest trade-off is choosing Atlas and no Docker: it keeps the setup light, but a reviewer must create an Atlas cluster before the app will run.

| Decision | Chosen | Alternative | Trade-off accepted |
| --- | --- | --- | --- |
| Database hosting | MongoDB Atlas | Local Mongo | Reviewers need their own free Atlas cluster and one connection string |
| Database layout | One shared database, collections owned per service | One database per service | Less isolation between services; simpler setup, split later by connection string |
| Runtime | Native Node processes | Docker Compose | No container isolation; no Docker install needed |
| Async communication | Transactional outbox over REST | RabbitMQ / Kafka | Polling adds up to \~2 s delay to timeline entries; no extra infrastructure |
| Entry point | Custom NestJS gateway | Calling services directly from the browser | One more app to run; one place for auth, CORS and rate limits |
| Token verification | RS256, verified at gateway | Gateway calls identity per request | Role change waits up to 15 min to apply; no per-request network hop |
| Service split | Identity, lead, activity | Two services | One more service to run; clearer ownership and a real cross-service flow |

**Risks**

- **Atlas setup friction for reviewers.** Without a connection string nothing runs. Mitigation: a clear startup error naming the missing `MONGO_URI`.
- **Shared database coupling.** A service could be changed to read another's collection. Mitigation: the ownership rule, models registered only in the owning service, and code review.
- **Atlas free tier limits** (shared cluster, connection caps). Mitigation: small connection pools per service; fine at demo scale.
- **Email ownership not verified** (from the PRD): a pre-assigned role goes to whoever registers that email first.
