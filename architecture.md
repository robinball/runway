# Runway — Architecture

## Stack

Same stack as Focal OS, deliberately. The point of this project is to practise on
the stack you'll use for Focal OS.

- **Backend**: Node.js + TypeScript + Express, deployed to Railway
- **Frontend**: Next.js 14+ (App Router) + TypeScript + Tailwind + shadcn/ui, deployed to Vercel
- **Database**: Supabase (dedicated Runway instance — do not share with Focal OS)
- **Auth**: Supabase Auth with magic links
- **LLM**: Anthropic API (Claude) for advisory output
- **Repos**: two — `runway` (backend) and `runway-web` (frontend)
- **Dev toolchain**: VS Code + Claude Code + git + GitHub

## Why same stack as Focal OS

The practice project gives you no transferable benefit if you use a different stack.
Same patterns, same tools, same problems — in a smaller context. When you move from
Runway to Focal OS, you're not learning the stack, you're scaling up what you already
know.

## Repo split

### `runway` (backend)
- Express server with a small API surface
- Routes for: creating/listing/updating/deleting events, triggering projection
  recalculation, generating advisory output
- Projection engine (pure TypeScript, no DB calls in the core logic)
- LLM integration for advisory generation
- CSV parsing for bank statement imports
- Scheduled daily job: recalculate projections, cache results

### `runway-web` (frontend)
- Next.js App Router application
- Routes: login, dashboard (main projection view), events list, event editor, settings
- Supabase Auth for login
- Reads directly from Supabase (RLS enforces user scoping)
- Calls backend for: CSV imports, advisory generation, projection refresh triggers

### Communication pattern
Identical to Focal OS:
- Frontend reads from Supabase directly for simple queries
- Frontend POSTs to backend for mutations, orchestration, LLM calls, file uploads
- Backend writes to Supabase
- Types duplicated between repos for v1 (small surface area, not painful)

## Data flow

```
User (Robin)
    │
    ▼
runway-web (Next.js on Vercel)
    │
    ├───► Supabase (direct reads, RLS enforced) ────┐
    │                                               │
    └───► runway backend (Express on Railway) ─────►┤
              │                                     │
              ├───► Supabase (writes, RLS bypassed)─┤
              │                                     │
              ├───► Anthropic API (advisory text)   │
              │                                     │
              └───► CSV parser (for imports)        │
                                                    │
                                                    ▼
                                              Supabase DB
```

## Core modules

### Projection engine

**The most important module, deserves care.**

Inputs: current balance, safety threshold, list of scheduled events (income and
outgoings) each with date, amount, recurrence rule.

Outputs: for each day in the next 90 days, the projected balance at end-of-day,
plus a list of events occurring that day.

Logic:
- Expand recurring events into individual occurrences within the 90-day window
- Sort all occurrences by date
- Running balance: start with current balance, add/subtract each event in date order
- Flag dates where projected balance < safety threshold
- Identify the lowest projected balance and when it occurs

Key design rules:
- **Pure function.** Takes inputs, returns output. No DB calls in the engine
  itself. Data fetched separately, passed in.
- **Deterministic.** Same inputs → same output. Makes testing trivial.
- **Fast.** 90 days × a couple of dozen events is a few hundred operations. Should
  run in under 10ms.

Why this matters: the projection engine is the core value. If it's slow,
non-deterministic, or entangled with I/O, everything built on top of it is worse.
Isolate it.

### Advisory generator

**Inputs to Claude**:
- Current balance, safety threshold
- Projection output (90-day forward projection with flagged shortfalls)
- Recent events history (for context on patterns)

**Output**: a short natural-language summary of the user's cash-flow position, with
specific suggestions if shortfalls are detected.

Design rules:
- Structured data in, natural language out
- Framed as "here's what I see, here are some options" — never prescriptive
- Claude sees the user's data for the advisory call and nothing else; no context
  beyond that call
- Advisory output cached per-day; regenerated only when events change or daily
  refresh runs
- Fallback to template-based output if Claude API is unavailable

**Example prompt shape** (for reference — refine during implementation):

```
You are summarising the cash-flow position of a single user for their own reference.
You are not a financial advisor. Your job is to describe what the numbers show and
offer options the user could consider.

Current balance: €X
Safety threshold: €Y
Projection for the next 30 days:
- [date]: [balance] [events that day]
- ...

Shortfalls (dates where balance < threshold):
- [date]: short by €Z
- ...

Write a short summary (under 150 words) describing the position. If there are
shortfalls, mention them specifically with dates and amounts. Suggest 2-3 concrete
options the user could consider. Use plain language. Frame suggestions as options,
not instructions. Do not give investment advice. Do not reference anything outside
the data provided.
```

### CSV importer

Bank statement imports. v1 supports one format (Robin's bank). Future: multiple formats.

- File upload endpoint receives CSV
- Parser normalises to a common shape (date, amount, description, type)
- Importer creates events in the database, tagged as "imported from CSV"
- Duplicate detection: if an imported event matches an existing one on date + amount
  + description, flag for review rather than auto-create
- Import history tracked (when, what file, how many events created)

## Data model

See `data-model.md` for the full schema. High-level:

- `users` — Supabase Auth handles most of this; small profile table for app-specific data
- `accounts` — one per user in v1, but the concept exists
- `events` — income and outgoing events, recurring or one-off
- `event_occurrences` — materialised occurrences of recurring events (generated and cached)
- `projections` — cached projection runs (optional, for performance)
- `advisory_outputs` — generated advisory text, cached per user per day
- `imports` — CSV import history

RLS on every table, scoped to `user_id` (matches Supabase Auth JWT claim).

## Scheduled jobs

**Daily refresh** (runs at 6am):
- For each user, recalculate projection
- Regenerate advisory output via LLM
- Cache results so the dashboard loads instantly

Only one user in v1 (you), but the pattern is built as if there are many.

## Security posture

Financial data is sensitive. Even as a personal tool:

- RLS mandatory on every table, enforced before any row is written
- Supabase service role key server-side only, never in frontend
- Auth via Supabase magic links — no passwords to manage
- HTTPS everywhere (Vercel and Railway handle this)
- No PII or balances in logs (redact amounts, account names in structured log output)
- Secrets in Railway/Vercel env vars, never in code, never in git
- Database backups via Supabase's built-in automated backups (daily)

## Performance targets

Very relaxed for a personal app:
- Dashboard loads in under 2s
- Adding/editing an event updates the projection in under 500ms
- CSV import of 200 rows completes in under 5s
- LLM advisory generation completes in under 10s (it's not on the critical path)

## Deferred decisions

- **Testing**: unit tests for the projection engine specifically (it's pure and
  deterministic — perfect testing target). Other modules tested as needed. Not a
  full test harness at scaffold stage.
- **Monitoring**: Railway logs + manual checks. No Sentry for v1. Add if you ever
  release publicly.
- **Backup of user data beyond Supabase defaults**: not needed for v1. If you ever
  release publicly, revisit.

## What this teaches you for Focal OS

Explicit mapping of Runway patterns to Focal OS patterns:

| Runway | Focal OS |
|---|---|
| Projection engine (pure function) | Task chase scheduler (pure logic, data passed in) |
| Advisory generator (structured → natural language) | Morning briefing, email triage classification |
| Daily scheduled refresh | Morning briefing cron at 7am |
| CSV import parser | Potential future feature for importing client data |
| RLS per user_id | RLS per company_id (same pattern, different column) |
| Magic link auth | Same auth pattern Focal OS will use |
| Events → event_occurrences (recurring expansion) | Task chase schedule (recurring nudges) |
| Shortfall detection → advisory | Client SLA risk detection → nudge |

Every pattern has a direct analogue. That's the point.

## Open questions

- [ ] Which bank's CSV format to support first? (Pick the one you use most — probably
      BOI, AIB, or Revolut)
- [ ] How far forward does the projection look? Default 90 days — is that right?
- [ ] What's the exact trigger for regenerating advisory output? (Any event change?
      Daily? On-demand only?)
