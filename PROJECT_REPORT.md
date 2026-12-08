# CampusPulse — Final Project Report

**Project:** CampusPulse (LNBTI Club & Event Portal) — a university club and event
governance system.
**Where it runs:** `http://localhost:3000` (source in `university-club-app/`)
**Audience for this report:** anyone who wants to understand how the project is
built and how work flows through it — no deep technical background assumed.

---

## 1. What the system does (in one paragraph)

Student clubs propose events. A Lecturer Coordinator checks each proposal and
chooses which Higher Authorities must approve it. Every assigned authority must
approve the **exact same version** of the proposal. Only then can the club publish
the event for students. Students register, pay (sandbox simulator), and check in
at the venue with a signed QR pass scanned by an organizer. Every step leaves an
audit trail and sends notifications to the people affected.

---

## 2. The roles (7 separate workspaces)

| Role | Workspace | What they can do |
|---|---|---|
| Student | Home, Events, Event page, Registrations, QR pass, Badges, Payments | Browse **published-only** events, register, pay (simulator), check in via QR |
| Club Organizer (officer) | Dashboard, Proposals, Events, Registrations, QR scanner, Refunds, Members | Submit proposals, publish approved events, manage own club's registrations/refunds |
| Committee member | Overview, Club Proposals tracker | **Read-only** view of own club's proposals (advisory only — no gate) |
| Lecturer Coordinator | Review queue, Assigned clubs | Endorse proposals (Gate 1), pick which authorities must approve, request changes |
| Higher Authority | Approval stages, Decision history | Approve / return / reject as one assigned seat (Gate 2) |
| Verification staff | Verification queue | Clear external-approval documents |
| Admin | Dashboard, Records, Roles, Audits | Configure clubs/roles, read the audit log |

**Key rule:** every workspace shows **only its own club's data**. A Sports officer
never sees IEEE's proposals, budgets, members, or refunds — and vice versa.

---

## 3. Important architecture & structure decisions

### 3.1 One front door for all data (`dataService`)
Every page talks to a single service module instead of touching the database
directly. This was a deliberate choice so that **rules live in one place**: if the
rule "only unanimous proposals publish" changes, it changes once, not on ten
pages. All pages also refresh automatically when data changes.

### 3.2 Two modes, one codebase (demo data + live database)
- **Demo mode:** the app runs on built-in sample data (clubs, proposals, events).
  Used for development, testing, and the viva demo.
- **Live mode:** the same code reads/writes a Supabase (cloud Postgres) database
  when connection keys are configured. A "Live DB / latency" badge in the top bar
  always shows which mode is active and how healthy the connection is.

### 3.3 Governance rules live in a small "kernel", not scattered across pages
All approval logic (who may act, which step a proposal must be in, unanimous
counting) sits in two small modules: `utils/governance.ts` (rules) and guarded
functions inside `dataService.ts`. Pages only **display** state and **ask** the
kernel to act — they cannot bypass it (e.g. a disabled Publish button is backed
by a service function that also refuses).

### 3.4 Versions are immutable snapshots
Every revision of a proposal is saved as a frozen snapshot, and every decision
(coordinator endorsement, each authority seat) is stamped with the revision number
it applies to. **Old approvals never carry over to a new version** — a corrected
proposal restarts review from the Lecturer Coordinator.

### 3.5 Publication points at the approved version (no drift)
Publishing does not just copy text into an event. It stores a pointer
(`published_revision`) plus a frozen snapshot of the approved content. The student
event page renders **that snapshot** (with an "Approved content · PROP-XXXX
rev #N" badge). After publishing, only operational fields (capacity, fee, venue,
open/close, cancel) may change — title, date, description and artwork are frozen.
To change those, the club submits a new revision and re-runs approvals.

### 3.6 QR passes are signed and single-use
A QR pass is `CP2 | one-time code | registration | event | time | signature`.
The signature proves CampusPulse issued it; the one-time code is recorded when
first scanned, so a screenshot or photocopy **cannot be reused**. Old unsigned
formats and bare registration codes are rejected outright at the scanner.

### 3.7 Money is honestly labelled as simulation
There is no real payment provider. All payment/refund screens carry a
**SANDBOX SIMULATOR · TEST MODE** banner, refunds require a human finance
decision (nothing auto-approves), and cancellation only *queues* refund requests
for review.

### 3.8 Server-side enforcement (database layer)
A SQL migration file (`supabase_governance_fix.sql`, run once in Supabase) adds:
club-scoped access rules, three tamper-proof workflow functions (endorse / decide /
publish that check everything server-side), an event content-freeze trigger, and
the one-time-code registry. The app works without it (graceful demo mode) but is
only fully locked down once it is applied.

---

## 4. Important workflows (end to end)

### 4.1 Proposal approval & event publication (the core workflow)
1. **Officer submits** → proposal enters `Pending Review` (no committee gate;
   any officer may submit straight to the Lecturer Coordinator).
2. **Gate 1 — Lecturer Coordinator** reviews the locked revision, writes a
   mandatory endorsement note, and **selects which authority seats** must approve
   (e.g. Dean + Bursar). Alternative outcomes: request revision, or reject.
3. **Gate 2 — Higher Authorities:** each selected seat approves the **exact same
   revision**. Progress shows honestly (e.g. "1/3 seats"). One approval never
   approves the whole proposal. Any seat may instead return it for revision or
   reject it.
4. **Publish (separate officer action):** only at unanimity does a Publish button
   enable. Publishing is never automatic. It freezes the approved snapshot and
   opens student registration.
5. **Revision at any point before publishing** creates a new revision and restarts
   the chain; prior seats' approvals stay on the old revision only.

### 4.2 Student registration → payment → check-in → badge
1. Student registers for a **published** event only (cancelled/closed events are
   visible but not registrable; full events show a waitlist note).
2. Paid events start a **10-minute payment hold**; paying in the sandbox
   simulator confirms the seat (no real charge).
3. The student's QR pass refreshes as a signed, 30-second token.
4. At the venue, the organizer's scanner verifies signature → event match →
   freshness → one-time-code unused → registration confirmed. Exactly one
   **Participation badge** is issued automatically on verified check-in.

### 4.3 Refunds
Student requests a refund with a reason → organizer reviews and approves/rejects
→ completion is recorded. Event cancellation queues refund **requests** for all
paid holders (never auto-approved). All simulator-only.

### 4.4 Notifications & audit
Every workflow transition (endorsed, revision requested, seat approved,
unanimous, published, cancelled, payment simulated) notifies the submitting
club's officers at their accounts — nobody has to re-open a proposal to discover
it moved. Every action is also written to the audit log with the real actor's
name (never a hardcoded placeholder).

---

## 5. Changes made over time (what changed and why)

### Phase 1 — Independent audit (read-only, nothing changed)
Walked the live app role by role and read the code. Found 8 critical fails:
cross-club data leakage, single-click approvals, decisions not tied to versions,
publication as an editable copy, forgeable QR, an unauthorized 5-seat committee
gate, no actor verification, and client-side money presented as real. Also
confirmed what was already solid: the registration race-protection function, the
real QR matrix rendering, route guards, and the one-service-layer pattern.

### Phase 2 — Governance rebuild (the fixes)
- **Scoping:** all queues, dashboards, creation forms and management screens
  filtered to the signed-in user's club / assigned clubs; cross-club pickers
  removed.
- **Unanimity:** per-seat, per-revision decisions; proposal approves only at N/N;
  honest progress shown on every screen including the publish gate.
- **Version locks:** every mutation declares the statuses it accepts; illegal
  transitions are rejected with an explanation instead of silently applied.
- **Publish pointer:** idempotent publish, frozen approved snapshot, student page
  renders the snapshot, post-publish content edits blocked.
- **QR:** signed single-use tokens, legacy/bare payloads rejected, auto-badge
  on check-in.
- **Committee gate removed** (product decision: advisory only) — no quorum
  bottleneck, no seat impersonation, tracker-style committee pages.
- **Actor checks:** central verification on all governance actions; read-only
  screens + disabled buttons for unassigned reviewers; audit log attributes the
  real actor.
- **Sandbox honesty:** test-mode banners, manual refund decisions, queued (not
  auto-approved) cancellation refunds.
- **Notifications:** fan-out on every transition to the affected club's accounts.
- **Server SQL:** migration file with scoped access rules, three workflow
  functions, content-freeze trigger, one-time-code table.

### Phase 3 — Proof (tests + live verification)
- Added the project's first test suite (`src/__tests__/governance.test.ts`,
  run with `npm test`): **16 tests, all passing** — cross-club denial,
  wrong-role denial, 1-of-2 non-approval, unanimity flip, unassigned-seat
  denial, revision-from-approved rejection, stale-approval reset, publish
  blocks, publish idempotency, content-freeze block, QR tamper/expiry/legacy/
  single-use.
- Re-verified each fix live in the browser (officer, coordinator, authority,
  scanner, committee) with zero console errors.

### Phase 4 — Clarity pass (labels, not logic)
- Fixed doubled "Stage 3: Stage 3:" labels; stage labels now derive from the
  actual routed seats ("awaiting 2 authorities (1/2)").
- Removed pre-filled endorsement/decision text (reviewers must write their own
  notes, minimum lengths enforced).
- Coordinator queue tabs de-duplicated (Pending no longer swallows revisions).
- Student dashboard stat numbers restyled to match Committee Overview
  (solid on-surface headline numerals).

---

## 6. What is done vs. what remains

**Done:** all 8 audited fails fixed in the app; 16/16 tests passing; typecheck
and production build green; live browser verification with no errors.

**Remaining (owner actions):**
1. **Run `supabase_governance_fix.sql`** in the Supabase SQL Editor (after the
   original setup file). Until then the cloud database still enforces the old,
   looser rules; the app already handles both states gracefully.
2. Optional hardening for later: real Supabase Auth-backed roles (replacing demo
   sessions), moving QR signing into an Edge Function so the secret never
   reaches the browser, and re-seeding past-dated demo events to current dates.

---

*Report prepared from the audited code, the implemented fixes, the passing test
suite, and live browser verification of every role on `http://localhost:3000`.*
