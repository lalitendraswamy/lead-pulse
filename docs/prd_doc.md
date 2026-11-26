# Lead Pulse — Product Requirements Document

Nov 25, 2026 · @Lallu

## Overview

Lead Pulse is a small internal tool that tells Kynhood's business-development team which prospect to contact next and what was last discussed with them.

**Problem.** KYN grows by bringing local businesses, home entrepreneurs and brand partners onto the platform. Kynhood supports 1,200+ hyperlocal businesses and has onboarded 400+ small businesses for KYN initiatives. Outreach at that volume, tracked in spreadsheets and chat threads, means follow-ups get missed and context is lost when a lead changes hands.

**Product.** A team member records a prospective business, what it might want from KYN, its current stage and the next follow-up date. Every call, meeting, email or WhatsApp is logged on the lead's timeline. The dashboard surfaces overdue and due-today follow-ups first.

**Why not a generic CRM.** It answers one question well and leaves out pipelines, quotes, invoicing and marketing automation. A sales rep should go from login to "who do I call now" in one screen.

## Goals and success criteria

The MVP succeeds when the example flow below runs end to end on a local machine and each role sees only what it is allowed to.

**Goals**

1. No follow-up is missed: every active lead has a next follow-up date, and overdue ones are impossible to overlook.
2. Context survives: anyone allowed to open a lead sees its full history of contacts and stage changes.
3. Access matches the role: Employees see company-level numbers only, Reps see every lead but work only the ones assigned to them, Managers see and steer everything.

**Success criteria (demo checklist)**

- [ ] A fresh install has exactly one user: the seeded Manager.
- [ ] A person signs up with a @kynhood.com email and lands as an Employee; any other domain is rejected.
- [ ] The Manager pre-assigns Sales Rep to priya@kynhood.com before she registers; when she signs up she lands directly as a Sales Rep.
- [ ] A Rep adds "Anna Nagar Bakery" with interests Deals & offers and Event promotion, follow-up tomorrow; it shows under Upcoming.
- [ ] The Rep logs a Call, moves the lead to Interested, sets a new follow-up; the timeline shows both entries.
- [ ] A lead whose follow-up date has passed shows under Overdue.
- [ ] A Rep can open any lead but can edit, log activity or change stage only on leads assigned to them; an Employee sees no contact details.
- [ ] A Manager assigns a second Rep to a lead and reopens a Lost lead; a Rep's attempt to reopen is refused.

**Non-goals:** replacing a full CRM, revenue forecasting, and contacting businesses from inside the tool.

## Users and roles

Three roles, each a strict step up from the one before; permissions are enforced by the backend, not just hidden in the UI.

- **Employee** — the default for every new sign-up. Sees a company overview: lead counts by stage, area and interest, and leads won this month. Never sees business contacts, notes or individual leads.
- **Sales Rep** — sees every lead read-only, and works only on leads assigned to them: edits details, logs activity, moves stages. A lead can have two or more assigned Reps.
- **Manager** — runs the team. Sees and works every lead, adds or removes Reps on a lead, reopens Won or Lost leads, archives leads, pre-assigns roles by email and changes users' roles. One Manager is seeded at install.

| Action | Employee | Sales Rep | Manager |
| --- | --- | --- | --- |
| View company overview (aggregate counts) | Yes | Yes | Yes |
| View lead list, board, lead detail and timeline | No | All leads (read-only) | All leads |
| See contact name, phone, email | No | All leads | All leads |
| Create a lead | No | Yes (assigned to self) | Yes (assigns any Reps) |
| Edit lead details | No | Assigned leads | All leads |
| Log an activity | No | Assigned leads | All leads |
| Change stage between active stages, or to Won / Lost | No | Assigned leads | All leads |
| Reopen a Won or Lost lead | No | No | Yes |
| Add or remove assigned Reps | No | No | Yes |
| Archive a lead | No | No | Yes |
| Pre-assign a role to an email, change a user's role, deactivate a user | No | No | Yes |

A Manager cannot remove their own Manager role, so the team always keeps at least one Manager.

## Sign-up and access

Only one account exists at install, the seeded Manager; everyone else registers with a Kynhood email and password, and gets either Employee or the role a Manager pre-assigned to that email.

1. **Seed:** a single Manager account is created on first start from environment settings. No other users are seeded.
2. **Sign-up** asks for full name, work email and password. The email domain must be on an allowlist, `kynhood.com` by default and configurable. Other domains get a clear error.
3. **Default role** is Employee, with no access to leads or contact data.
4. **Pre-assigned role:** a Manager can enter an email and a role (Sales Rep or Manager) before that person registers. The Team screen shows it as "Invited, not registered" and the Manager can change or cancel it. When that person signs up with the email and sets a password, the account is created with that role, and their first login lands on that role's screens.
5. **Later promotion:** a Manager can change any registered user's role from the Team screen; it takes effect at their next login.
6. **Password rules:** at least 8 characters with a letter and a number; stored hashed, never returned by any API.
7. **Login** with email and password. A session expires after a fixed time and the user logs in again. Repeated failed logins are rate-limited.
8. **Deactivated users** cannot log in; they are removed from leads' assigned Reps by a Manager, and their history stays.
9. **Emails are unique** and case-insensitive, for registered users and pending invites alike: `Ravi@Kynhood.com` and `ravi@kynhood.com` are the same.

**Known risk:** email ownership is not verified in the MVP, so whoever registers a pre-assigned email first gets its role. Email verification is the fix and is out of scope for this build.

## Lead data

The product has three records a user deals with: a **User**, a **Lead**, and the **Activities** on a lead's timeline.

**Lead fields**

| Field | Required | Rules |
| --- | --- | --- |
| Business name | Yes | 2–120 characters |
| Area / neighbourhood | Yes | 2–80 characters, e.g. Anna Nagar |
| City | No | Up to 60 characters |
| Contact person | Yes | 2–80 characters |
| Phone | One of phone or email | Indian mobile, +91 and 10 digits |
| Email | One of phone or email | Valid email format |
| Interests | Yes, at least one | Several of: Event promotion, Deals & offers, Marketplace presence, Brand partnership, Other |
| Stage | Yes | Defaults to New lead |
| Assigned Reps | Yes | One or more active Sales Reps or Managers; the creator by default |
| Next follow-up date | Yes for active stages | Date only, today or later when set |
| Lost reason | Yes when stage is Lost | Up to 300 characters |
| Archived | System | Set by a Manager; hidden from lists, kept in history |
| Created by, created at, updated at | System | Set automatically |

**Stages:** New lead → Contacted → Interested → Meeting scheduled are *active*; Won and Lost are *closed*. Any active stage can move to any other stage, in any direction. Only a Manager can move a closed lead back to an active stage.

**Activity types:** Call, Meeting, Email, WhatsApp — logged by a person, each with a summary (1–1,000 characters) and the date it happened. Stage change, Rep assignment change and reopen are logged *automatically* by the system and cannot be edited.

Activities are append-only: they can be added but not edited or deleted, so the timeline is a reliable record.

## Functional requirements (MVP)

Everything in this section ships in the MVP; numbering lets tests and commits refer back to a requirement.

**Accounts**

- **FR-1** Sign up with name, Kynhood email and password; new users become Employees unless a Manager pre-assigned a role to that email.
- **FR-2** Log in and log out; the UI shows only the screens the user's role allows.
- **FR-3** Manager views all users and pending invites, pre-assigns a role to an email before registration, changes a registered user's role, or deactivates a user.

**Leads**

- **FR-4** Rep or Manager creates a lead with the fields in Lead data, plus an optional short note that becomes the first timeline entry.
- **FR-5** Edit a lead's details; every field is validated the same way as on create.
- **FR-6** Change a lead's stage. Moving to an active stage requires a next follow-up date; moving to Won or Lost clears it, and Lost requires a reason.
- **FR-7** Manager reopens a Won or Lost lead to an active stage with a new follow-up date.
- **FR-8** Manager adds or removes assigned Reps on a lead; a lead always keeps at least one.
- **FR-9** Manager archives a lead; it disappears from lists, board and dashboard but its history is kept.

**Activity timeline**

- **FR-10** Log a Call, Meeting, Email or WhatsApp with a summary and date; optionally update the next follow-up date in the same step.
- **FR-11** System entries are added automatically for stage change, Rep assignment change and reopen, showing who did it and when.
- **FR-12** Lead detail shows the timeline newest first, and the latest entry on list rows and board cards.

**Finding work**

- **FR-13** Follow-up dashboard with three sections: Overdue, Due today, Upcoming (next 7 days), each sorted by date, oldest first. Reps see follow-ups for leads assigned to them; Managers see all, filterable by Rep.
- **FR-14** Lead list with filters (stage, area, interest, assigned Rep, and a My leads / All leads toggle), search by business name, sorting and pagination.
- **FR-15** Board view: one column per stage; dragging a card changes its stage (only on leads the user may work on) and opens the same prompt as FR-6 when a date or reason is needed.
- **FR-16** Company overview for all roles: counts by stage, by area and by interest, and leads won this month. No contact details.

## Business rules

These rules hold no matter which screen or request triggers the change, so they are enforced on the server.

- **BR-1 Overdue:** a lead is overdue when its next follow-up date is before today in IST (Asia/Kolkata) and its stage is active. Due today = equal to today in IST.
- **BR-2 Follow-up date:** required for every active lead; when set or changed it cannot be in the past.
- **BR-3 Closing:** Won or Lost clears the follow-up date; Lost needs a reason. A closed lead never appears on the follow-up dashboard.
- **BR-4 Reopening:** only a Manager can move a Won or Lost lead back to an active stage, and must give a new follow-up date.
- **BR-5 Contact:** at least one of phone or email is present. Phone is stored in one standard form (+91XXXXXXXXXX).
- **BR-6 Assignment:** a lead has one or more assigned Reps, each an active Sales Rep or Manager. A Rep who creates a lead is assigned to it; only a Manager adds or removes assignees. Only assigned Reps and Managers can change a lead; every other Rep sees it read-only.
- **BR-7 No hard delete:** leads are archived, users are deactivated, activities are never removed.
- **BR-8 Concurrent edits:** if two people edit the same lead at once, the second save is rejected with a "this lead changed, reload" message instead of silently overwriting.
- **BR-9 Errors:** every rejected request returns a clear message naming the field and the rule, shown next to that field in the UI. Not-allowed actions return "not permitted", and for an Employee any lead URL behaves as "not found".

## Screens

Eight screens cover the MVP; the UI stays plain, and every role lands on the screen most useful to it.

| Screen | Who sees it | What it shows | Requirements |
| --- | --- | --- | --- |
| Sign up / Log in | Everyone | Forms with field-level errors | FR-1, FR-2 |
| Follow-ups (home for Rep, Manager) | Rep, Manager | Overdue (highlighted red), Due today, Upcoming 7 days; quick "log activity" on each row | FR-13 |
| Leads list | Rep, Manager | Table with filters, search, sort, pagination; assigned Reps and latest activity per row; My / All toggle | FR-14 |
| Board | Rep, Manager | Kanban column per stage, drag to move | FR-15 |
| Lead detail | Rep (all; works if assigned), Manager | Details, stage control, activity timeline, log-activity form; Manager sees assign Reps, reopen, archive | FR-5 to FR-12 |
| Add / edit lead | Rep, Manager | Form with multi-select interests and date picker | FR-4, FR-5 |
| Company overview (home for Employee) | Everyone | Counts by stage, area, interest; won this month | FR-16 |
| Team | Manager | Users and pending invites; pre-assign a role by email, change role, deactivate | FR-3 |

Each screen has a loading state, an empty state ("No overdue follow-ups — nice work") and an error state.

## Key user flows

Four flows make up the demo; together they touch every role and every core requirement.

**Flow A — Rep works a new lead**

1. Priya (Sales Rep) adds "Anna Nagar Bakery", area Anna Nagar, interests Deals & offers and Event promotion, note "wants to promote weekend offers", follow-up tomorrow.
2. The lead appears under Upcoming on her Follow-ups screen and in the New lead column of the Board.
3. Next day it moves to Due today. She calls, logs a Call ("owner keen, wants pricing"), moves it to Interested and sets a follow-up in 3 days.
4. The timeline shows her Call and the system's stage-change entry.

**Flow B — A missed follow-up**

1. Priya does not call on the follow-up date.
2. The next morning the lead sits at the top of Overdue, highlighted.
3. The Manager, viewing all leads, sees it in Overdue with Priya as owner and assigns Arjun as a second Rep on it; both now see it in their follow-ups, and the timeline records the change.

**Flow C — Closing and reopening**

1. Arjun moves the lead to Lost with reason "budget not available this quarter"; it leaves the dashboard.
2. Two months later the Manager reopens it to Contacted with a new follow-up date. Arjun cannot do this himself.

**Flow D — Onboarding and roles**

1. On a fresh install only the seeded Manager exists. From the Team screen the Manager pre-assigns Sales Rep to priya@kynhood.com and arjun@kynhood.com.
2. Priya registers with that email and a password, logs in, and lands straight on Follow-ups as a Sales Rep.
3. Meera, who was not pre-assigned, signs up with meera@kynhood.com and lands on Company overview as an Employee: 42 leads, 9 won this month, top area Anna Nagar. She has no Leads, Board or Follow-ups menu, and a lead URL shows "not found".
4. Later the Manager promotes Meera to Sales Rep; on her next login she gets the Rep screens.
5. Arjun opens Priya's bakery lead and can read its timeline, but the edit, stage and log-activity controls are disabled until the Manager assigns him.

Names and numbers here are sample data for the demo.

## Non-functional requirements

These are product-level requirements that map one-to-one to the assignment's evaluation areas; how they are built is left to the architecture document.

| Evaluation area | Requirement |
| --- | --- |
| Architecture | The backend is split into at least two independently runnable services along clear ownership lines (accounts, leads, activity timeline); the UI talks to one entry point. |
| Engineering practice | Every input is validated with field-level errors; configuration comes from environment settings checked at startup; errors return a consistent shape; core business rules (BR-1 to BR-9) have automated tests. |
| Security | Passwords hashed; authenticated sessions with expiry; role checks enforced on the server for every request; rate-limited login and sign-up; contact data never sent to Employees; secure HTTP headers and restricted cross-origin access; no secrets committed. |
| Observability | Every request can be followed across services with one request ID in the logs; structured logs, traces and basic metrics (request count, latency, errors) for each service. |
| Data | MongoDB; each service owns its own data; indexes support the dashboard, list filters and search; timestamps on every record. |
| Run locally | The full app starts with one documented command and comes with a single seeded Manager account; no other users are seeded. |
| Documentation | README covers architecture, service communication, database design, how to run and test, and the AI tools and models used. |

**Performance target:** dashboard and list load in under 1 second locally with 1,000 generated test leads.

## Out of scope and nice-to-haves

The 24-hour build window decides this list: anything not in the MVP is either a stretch item or deliberately left out.

**Nice-to-have (only after the MVP and its tests are done)**

- Duplicate warning when a new lead's phone matches an existing lead
- Win rate and average days to close on the Company overview
- In-app reminder badge showing the count of overdue follow-ups
- CSV export of the lead list for Managers

**Out of scope**

- Sending emails, SMS or WhatsApp, and any push or email notifications
- Email verification, password reset by email, SSO
- Calendar integration and meeting booking
- File, photo or document uploads
- CSV import and bulk edits
- Mobile app, multiple companies (multi-tenancy), multiple languages
- Revenue, deal value and forecasting
- Hosting or deployment; the app runs locally only

## Assumptions and open questions

The assumptions below are what this PRD was written on; the open questions should be settled before the first commit.

**Assumptions**

- Kynhood staff emails end in `kynhood.com`; the allowlist is configurable if not.
- The whole team works in IST, so all "today" and "overdue" logic uses Asia/Kolkata.
- Team size is small (tens of users, a few thousand leads), so no special scaling work is needed.
- Kynhood's figures in the Overview (1,200+ businesses, 400+ onboarded) are confirmed by the author.

**Open questions**

- [ ] Is City needed, or is area enough for a single-city team?\
Yes
- [ ] Should a Manager be able to edit or hide a wrongly logged activity, or is append-only strict?\
Yes, Manager should ideally has capabilities like Admin
- [ ] Can an assigned Rep add a colleague to their lead, or only a Manager? (Current answer: Manager only.)\
 Manager only.
