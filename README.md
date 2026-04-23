# Runway — Documentation

Planning documents for Runway, a personal cash-flow planning tool built as a practice
project for the Claude Code + Railway + Supabase + Next.js stack.

## The files

### `vision.md`
What Runway is, who it's for, what it does, what it deliberately isn't. Core
principles. Success criteria for v1. What this project teaches as practice for
Focal OS.

### `architecture.md`
Stack decisions and why they match Focal OS. Repo structure, data flow, core
modules, security posture, performance targets.

### `data-model.md`
Full Supabase schema with RLS policies, triggers, migration strategy, and seed
data for development.

### `advisory-spec.md`
How the LLM-based advisory generator works: input shape, output shape, tone
branches, the prompt, validation rules, fallback, caching. This is the module
that most directly parallels Focal OS's morning briefing work.

### `build-sequence.md`
Seven-phase build plan, roughly 10 evenings of work. What to build, what order,
exit criteria per phase. What to do after v1 ships (use it for 4 weeks, then
decide).

## How to use these

- Before any coding session, skim the relevant doc.
- Update a doc in the same commit as code that depends on a new decision.
- If you find yourself wanting to build something not in these docs, stop and
  check whether it's scope creep.

## Reminders to self

- Runway is a **practice project**. The goal is stack fluency for Focal OS.
- Do not release publicly without revisiting the security, legal, and competitive
  framing. This is personal tooling.
- Resist scope creep. Ship v1, use it for 4 weeks, then decide about v2.
