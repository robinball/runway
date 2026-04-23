# Runway — Build Sequence

## Goal

Ship a working v1 of Runway in roughly 5–10 evenings of focused work. You personally
using it daily for 4 weeks, with at least one shortfall correctly flagged, counts
as success.

This is paced for evening work around other projects, not full-time. If you're
doing this full-time, compress by half.

## Phase 1: Foundation (Evenings 1–2)

**Goal**: both repos scaffolded, deployed, talking to each other, empty database.

### Evening 1 — Backend scaffold
- Create `runway` repo on GitHub
- Set up local folder, drop in `CLAUDE.md` and `docs/` directory
- Claude Code session: scaffold Express + TypeScript + Railway-ready backend (see
  `setup-prompts.md` or reuse the Focal OS backend scaffold prompt, adapted)
- Deploy to Railway, verify `/health` endpoint responds
- Set up Supabase project for Runway (separate from Focal OS)
- Initialise `supabase/migrations/` folder, configure Supabase CLI

### Evening 2 — Frontend scaffold + first migration
- Create `runway-web` repo on GitHub
- Claude Code session: scaffold Next.js + TypeScript + Tailwind + shadcn (reuse
  Focal OS frontend scaffold prompt, adapted)
- Deploy to Vercel, verify it loads
- Write migration 001 (schema from `data-model.md`), apply to Supabase
- Verify RLS is working: try to read tables without auth, confirm it fails

**Exit criteria**: backend responds on production URL, frontend loads on production
URL, database has empty tables with RLS enabled.

## Phase 2: Auth and shell (Evening 3)

**Goal**: you can sign in, see an authenticated dashboard, sign out.

- Supabase Auth magic link flow in the frontend
- `/login` page with email input, sends magic link via Supabase
- `/app` route group protected by middleware — redirect unauthenticated users to `/login`
- Basic authenticated layout: header with your name, sign-out button, nav placeholders
- Sign up your own email, confirm profile row gets created via the trigger
- Confirm primary account row gets created via the trigger

**Exit criteria**: you can go to the deployed app, sign in with a magic link, land
on an authenticated placeholder dashboard, and sign out.

## Phase 3: Events CRUD (Evenings 4–5)

**Goal**: you can add, edit, and delete income and outgoing events manually.

### Evening 4 — Events list and creation
- `/app/events` page showing all your events in a table
- "Add event" button opens a dialog with a form
- Form fields: name, direction (inflow/outflow radio), amount (in display €, converted
  to cents on save), first occurrence date, recurrence (dropdown)
- react-hook-form + zod for validation
- Save to Supabase via backend POST endpoint
- List refreshes after create

### Evening 5 — Edit, delete, toggle active
- Clicking an event in the list opens an edit dialog (same form, pre-filled)
- Delete button (with confirmation dialog)
- Toggle `is_active` to pause events without deleting them
- Edit and delete go via backend POST/DELETE endpoints

**Exit criteria**: you can populate the app with your real upcoming events and bills
in roughly 15 minutes. No projection yet — just data entry.

## Phase 4: Projection engine (Evenings 6–7)

**Goal**: the core module. Given events, produce a 90-day projection.

### Evening 6 — Pure projection logic
- Create `src/modules/projection/engine.ts` in the backend
- Pure function: takes `(currentBalance, safetyThreshold, events[], horizonDays)`,
  returns projection
- Recurring event expansion logic (weekly, fortnightly, monthly, yearly)
- Daily balance calculation
- Shortfall detection
- Write unit tests for the engine with fixed fixtures — this is the one module
  that really deserves testing

### Evening 7 — Dashboard chart
- Backend endpoint: `POST /api/projections/refresh` recalculates and caches projection
- Frontend `/app` dashboard:
  - Current balance card
  - Projection line chart (use shadcn/ui's charts or recharts directly) — balance
    over time, with threshold line overlaid
  - Lowest point highlighted
  - Shortfall dates highlighted in red
- Page triggers refresh on load if projection is stale (>1 hour old)

**Exit criteria**: you see a real chart of your real money, projected 90 days
forward, with real shortfalls (if any) flagged.

## Phase 5: Advisory generator (Evening 8)

**Goal**: natural-language summary of the projection with suggestions.

- Backend module `src/modules/advisory/`
- Builds the `AdvisoryInput` from projection + events + outstanding inflows
- Calls Claude API with the prompt from `advisory-spec.md`
- Validates the response (tone matches data, referenced events exist)
- Caches to `advisory_outputs` table
- Frontend: advisory card on dashboard, prominently placed above the chart
- "Refresh" button to regenerate on demand

**Exit criteria**: dashboard shows current balance, projection chart, AND a
natural-language summary with suggestions for your actual financial situation.

## Phase 6: CSV import (Evening 9)

**Goal**: import past transactions from a bank CSV export.

- Pick one bank format to support first (your primary bank)
- Backend: file upload endpoint, parser for that bank's CSV format, normaliser to
  event shape
- Duplicate detection against existing events
- Creates events with `imported_from_csv_id` set
- Frontend: `/app/import` page, drag-and-drop file upload, shows preview before
  committing, then commits on confirm

**Exit criteria**: you can upload a CSV of last month's transactions and have them
appear as events.

**Note**: CSV import is useful for backfilling recurring events you've forgotten
about ("oh right, I forgot about that €8/month subscription"). It's less useful for
forward projection, which is the core value. Don't over-invest in parsing multiple
bank formats — one format is enough for v1.

## Phase 7: Scheduled refresh and polish (Evening 10)

**Goal**: daily refresh runs automatically, UI is polished enough to actually use.

- Railway cron: daily at 6am, regenerate projections and advisory for all users
  (currently just you)
- Dashboard empty states ("no events yet, add one" for new users)
- Loading states for projection refresh and advisory generation
- Error states with retry buttons
- Mobile layout check — confirm dashboard is usable on phone
- Add a "safety threshold" setting in a settings page (pre-populated from default)

**Exit criteria**: you've used the app for a full day without encountering rough
edges that would stop you using it tomorrow.

## Post-v1: Use it for 4 weeks

After Phase 7, stop building. Use it.

For 4 weeks:
- Update events as bills come in and paychecks land
- Import CSVs weekly to catch things you forgot
- Read the advisory each morning
- Note in a sticky file what you wish was different

After 4 weeks, decide:
- Does this warrant a v2? (Household mode, voice input, public release)
- Has it genuinely helped your cash flow planning?
- What did you learn about the stack that you'll apply to Focal OS?

If the answer to "did it help" is no, delete it and keep the learnings. Practice
projects that don't get used are a fine outcome as long as you learned something.

## Parallel activities

Not all evenings are Runway evenings. Interleave with:

- Focal Media pitch preparation (the morning briefing demo is separate work)
- Freelance AI work (cash flow)
- Solar Directory (don't let it die)

A realistic schedule over 2 weeks: 3 Runway evenings per week, 5 evenings of other
work. Don't try to marathon this — the point is to practise the stack, not to ship
at speed.

## Risks

### Risk: scope creep
The single biggest risk. Every phase will tempt you to add features. Categorisation,
tags, reports, goals, multiple accounts, multiple currencies. Resist all of these
for v1. The goal is the stack, not the product surface.

**Mitigation**: before adding any feature not in this doc, ask: "Does this teach me
something I'll need for Focal OS?" If no, don't build it.

### Risk: perfectionism on the projection engine
The engine is the one place where correctness genuinely matters (it's computing your
money). But "correctness" for a personal tool is "produces the right number for my
typical events." Don't generalise beyond what you actually use.

**Mitigation**: test against fixtures that match your real events. Don't try to
handle every edge case under the sun.

### Risk: deployment surprises
First time deploying to Railway and Vercel can have small frustrations (env var
issues, build config, domain setup). These are fine and part of the learning.

**Mitigation**: do Phase 1 end-to-end including deploys before writing any business
logic. Get the plumbing right before filling it with water.

### Risk: the advisory is unimpressive
LLM-generated output from a small input can feel generic. If it does, the fix is
usually better input (more event detail, better categorisation of outstanding
inflows) rather than prompt tuning.

**Mitigation**: if advisory quality is bad, spend an evening on the input side
before touching the prompt.

## What this maps to in Focal OS

| Runway phase | Focal OS equivalent |
|---|---|
| Phase 1 (scaffolding) | Focal OS Week 5–6 (foundation) |
| Phase 2 (auth) | Focal OS auth setup, part of Week 5–6 |
| Phase 3 (events CRUD) | Task engine + event tracking in Focal OS |
| Phase 4 (projection engine) | Task chase scheduler (same "pure function, expand recurring" pattern) |
| Phase 5 (advisory) | Morning briefing, email triage |
| Phase 6 (CSV import) | Potentially: client data import for Focal OS onboarding |
| Phase 7 (scheduled refresh) | Focal OS morning briefing cron |

Every pattern you touch in Runway will show up in Focal OS. That's why this is a
good practice project.
