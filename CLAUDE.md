# Runway — CLAUDE.md

## What this is

Runway is a personal cash-flow planning tool. It tracks income and outgoing events,
projects the balance forward 90 days, flags shortfalls, and generates natural-language
advisory output.

This is a **practice project** built to gain experience with the Claude Code +
Railway + Supabase + Next.js stack before tackling Focal OS. Full context lives in
`docs/` — read those before writing code.

Single user (me), single account, EUR only, web only, not public.

## Core principles

1. **Practice project discipline.** Every feature should either teach a stack pattern
   I'll need for Focal OS, or directly address personal cash-flow awareness. If it
   does neither, it doesn't belong in v1.

2. **Forward-looking, not retrospective.** The app answers "will I be okay on the
   15th" not "where did my money go last month". Every view prioritises projection.

3. **Multi-tenant schema from day one.** Even though v1 has one user, the pattern
   (RLS by user_id, everything scoped) is built properly. Migration to household
   later is then trivial.

4. **Honest about uncertainty.** Projections reflect what's been entered. Advisory
   output is pattern-matching on arithmetic, not financial advice. Never prescriptive.

5. **Small surface, high clarity.** Resist categorisation, reporting, goals, and
   multiple accounts in v1. One account, one currency, one projection view.

6. **Silence when there's nothing to say.** Advisory output should be brief when
   things are fine. No padding, no fake concerns.

## Stack

- **Runtime**: Node.js (LTS)
- **Language**: TypeScript, strict mode
- **Backend framework**: Express
- **Hosting**: Railway (auto-deploy from GitHub main)
- **Database**: Supabase (dedicated Runway instance, separate from Focal OS)
- **Auth**: Supabase Auth, magic links only
- **Frontend**: Next.js App Router + Tailwind + shadcn/ui, deployed to Vercel
  (separate repo: `runway-web`)
- **LLM**: Anthropic API (Claude)
- **File uploads**: Supabase Storage for CSV imports

## Repository layout

```
runway/
├── CLAUDE.md
├── README.md
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
├── docs/                        # Planning docs
│   ├── README.md
│   ├── vision.md
│   ├── architecture.md
│   ├── data-model.md
│   ├── advisory-spec.md
│   └── build-sequence.md
├── src/
│   ├── index.ts
│   ├── config/
│   ├── lib/                     # supabase, anthropic clients
│   ├── modules/
│   │   ├── events/              # CRUD for events
│   │   ├── projection/          # projection engine (pure logic)
│   │   ├── advisory/            # LLM advisory generator
│   │   └── imports/             # CSV importer
│   ├── routes/
│   ├── jobs/                    # scheduled jobs (daily refresh)
│   ├── types/
│   └── utils/
├── supabase/
│   └── migrations/
└── tests/
```

## Data model conventions

- Every table has `id` (uuid), `user_id` (uuid, foreign key to auth.users), `created_at`,
  `updated_at`.
- RLS on every table, scoped to `user_id = auth.uid()`.
- Monetary values stored as integer cents (never floating point).
- Dates stored as `date` when time doesn't matter, `timestamptz` when it does.
- See `docs/data-model.md` for the full schema.

## Code conventions

- **TypeScript strict mode, no `any`** without justification.
- **Small files.** Split anything over ~200 lines.
- **No `console.log` in committed code.** Use a logger (pino).
- **Async/await, not raw promises.**
- **Errors are `Error` subclasses, not strings.** Named errors for distinguishable
  failure modes.
- **Env vars only through `src/config/`.** Never `process.env.FOO` scattered through
  the code.
- **Named exports preferred** over default exports.
- **Pure functions where possible.** Especially the projection engine — data in, data
  out, no I/O.

## Module-specific rules

### Projection engine (`src/modules/projection/`)
- **Pure function at the core.** Takes typed inputs, returns typed output. No DB,
  no network, no logging side effects.
- Data is fetched separately and passed in.
- Recurring event expansion handled inside the engine.
- Deterministic — same inputs always produce the same output.
- Unit tested with fixed fixtures. This is the one module that really deserves tests.

### Advisory generator (`src/modules/advisory/`)
- Input is a typed `AdvisoryInput` object, all amounts in cents.
- Claude output is JSON, parsed and validated before returning.
- Validation catches: invalid JSON, tone mismatches, hallucinated event references.
- Fallback to template output if Claude API fails.
- Cached per user per day.
- See `docs/advisory-spec.md` for the prompt, validation rules, and fallback logic.

### CSV importer (`src/modules/imports/`)
- Parser produces a normalised event shape.
- Duplicate detection against existing events (date + amount + description match).
- Import creates events with `imported_from_csv_id` set for traceability.
- v1 supports one bank format. Don't build a pluggable multi-format system
  prematurely.

## Things to not do

- Do not add categorisation, tags, reporting dashboards, or goal tracking in v1.
- Do not support multiple accounts in v1 (schema allows it, UI doesn't).
- Do not support multiple currencies in v1.
- Do not integrate with live bank APIs (Plaid, TrueLayer, Nordigen). Regulated
  rabbit hole.
- Do not release publicly without revisiting the security, legal, and competitive
  framing.
- Do not bypass RLS with service role without a comment explaining why.
- Do not commit `.env`, API keys, bank data, or balances.
- Do not build features that aren't in `docs/build-sequence.md`. If it's not in the
  build sequence, it's not in v1.

## Things to actively do

- Update the relevant doc in `docs/` **in the same commit** as code that depends on
  a new decision.
- Write unit tests for the projection engine.
- Use real data (your own financial events) from Phase 3 onwards. The app is not
  interesting with fake data.
- Deploy early (Phase 1). Fight deployment issues at the start, not at the end.

## Development workflow

- Feature branches off `main`, named `feat/<module>` or `fix/<area>`.
- Small commits, imperative messages.
- Railway auto-deploys from `main`. Main must always be deployable.
- Local dev: copy `.env.example` to `.env`, run `npm run dev`.

## Scheduled jobs

- **Daily refresh** at 06:00 Europe/Dublin: recalculate projections for all users,
  regenerate advisory output via Claude.

In v1 there's only one user (me), but the job is written to iterate over all users.

## Open questions

- [ ] Which bank's CSV format to support first? (Pick based on what I use most)
- [ ] Projection horizon — default 90 days, user-configurable eventually?
- [ ] How often to re-run the daily refresh if the user doesn't open the app? (Keep
      at once/day for v1)
