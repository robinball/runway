# Runway — Vision

## What it is

Runway is a personal cash-flow planning tool. It tracks the money you have, the
money you expect to receive, and the bills you know are coming, then projects the
balance forward and tells you when you'll run short.

It is built as a practice project to gain experience with the Claude Code + Railway
+ Supabase + Next.js stack. It is not a public product. It is not financial advice.
It is a tool for personal cash-flow awareness.

## Who it is for

**v1 user**: Robin. One person, one account, one currency (EUR).

**Why this user**: someone with lumpy income across multiple projects and clients who
needs to know, on any given day, whether the next two weeks balance. A traditional
"budgeting app" tracks categories of spending after the fact. Runway projects
forwards and flags shortfalls before they happen.

## The core problem it solves

Income is lumpy. Outgoings are lumpy. Knowing the current balance doesn't tell you
whether the 15th of next month is a problem. The human brain is bad at holding
"money coming in on the 28th, rent due the 1st, insurance on the 15th, freelance
invoice pending but unpaid" all at the same time, and the answer is usually either
"you're fine, relax" or "you need to chase that invoice this week" — but you can't
tell which without doing the maths.

Runway does the maths, continuously.

## What it does

### 1. Holds a model of money over time
- A single account with a current balance
- Scheduled income events (salary, recurring client payments, one-off invoices)
- Scheduled outgoings (rent, utilities, subscriptions, one-off bills)
- Each event has a date, an amount, and a type (recurring or one-off)

### 2. Projects the balance forward
- On any given future date, what's the projected balance
- Visualisation: a line chart showing balance over time
- Key dates highlighted: lowest point, dates where balance dips below a safety threshold

### 3. Flags shortfalls
- User sets a safety threshold (e.g. "I want to keep at least €500 in the account at all times")
- System flags any future date where projected balance drops below threshold
- Most urgent shortfall shown prominently

### 4. Generates advisory output
- Natural-language summary of the next 4 weeks
- If there's a shortfall: what's the gap, when, and what are the options
- Advisory framing, not prescriptive: "You'll be €300 short on the 15th. The Revolut
  invoice for €500 is outstanding — chasing that would cover it. Alternatively,
  delaying the Netflix renewal until the 20th would buy you time."

### 5. Suggests rebalancing
- If a shortfall is detected, the system can propose specific changes
- Shifting a non-urgent outgoing to a later date
- Flagging a chase-worthy outstanding invoice
- Highlighting subscriptions that could be paused

## What it is not

- **Not a budgeting app in the Mint/YNAB sense.** It doesn't categorise spending
  after the fact. It doesn't show "you spent 40% of your budget on food". It's
  forward-looking, not retrospective.
- **Not a financial advisor.** The "advice" it produces is pattern-matching on
  arithmetic, clearly framed as suggestions about your own data, not professional
  guidance.
- **Not a bank integration.** Transactions are entered manually or imported via CSV.
  No Plaid, no TrueLayer, no live bank feeds. These are regulatory rabbit holes for
  v1.
- **Not multi-user.** Single user, single account. The schema supports future
  expansion but v1 is solo.
- **Not multi-currency.** EUR only. FX logic is complexity you don't need to learn
  in a practice project.
- **Not a public product.** Hosted somewhere (Vercel free tier, Railway hobby
  instance), accessed by you, not released.

## Core principles

**Forward-looking, not retrospective.** The app answers "will I be okay on the 15th"
not "where did my money go last month". Every view prioritises projection over
history.

**Small surface, high clarity.** Fewer features, better executed. One account, one
currency, one view of the future. Resist the temptation to add categorisation,
reporting, exporting until the core works well and you've used it for weeks.

**Honest about uncertainty.** Projections are based on what you've entered. If you
haven't entered an expected income, the projection won't include it. The system
should make its assumptions visible: "Based on 12 scheduled events over the next
30 days, lowest projected balance is €X on date Y."

**The advisory is suggestions, not prescriptions.** Frame every LLM-generated
suggestion as one option among many. Never "you should do X." Always "you could do
X, or Y, or Z."

**Practice project discipline.** The goal is to learn the stack. If a feature isn't
teaching you something useful for Focal OS, it doesn't belong in v1.

## What Runway teaches you (as practice for Focal OS)

This is the secondary purpose but it's worth naming explicitly:

- **Multi-tenant schema patterns** with RLS, even though v1 is solo — you'll feel
  the pattern without the complexity of multiple tenants
- **Supabase Auth** flow end-to-end (magic links)
- **Next.js + TypeScript + Tailwind + shadcn** for a real UI with forms, tables, charts
- **Railway-deployed backend** with scheduled jobs (daily balance projection refresh)
- **CSV file upload and parsing** (Focal OS may need similar patterns for client data imports)
- **LLM-generated advisory content** from structured data (directly transferable to
  Focal OS briefings and email triage)
- **Date arithmetic and recurring event expansion** (tasks in Focal OS will need this)

Every major pattern you'll need for Focal OS shows up somewhere in Runway, in a
smaller, lower-stakes form.

## Success criteria for v1

Runway is "done" when:

- You've used it daily for 4 weeks
- It has correctly flagged at least one shortfall you would otherwise have missed
- The advisory output has been useful at least three times
- You feel genuinely comfortable with the stack — you can open a fresh Claude Code
  session and build new features without referring back to scaffolding docs

That's the bar. Not "public launch". Not "feature parity with YNAB". Four weeks of
personal use and stack fluency.

## After v1 — if you want to extend

Deferred for v2 consideration after 4+ weeks of personal use:

- Household mode (2 users sharing one budget)
- Multiple accounts (current, savings, business)
- Multi-currency
- CSV import from multiple bank formats
- Voice input ("add a €50 expense on the 15th")
- Public release (with the caveats discussed — legal framing, security posture,
  competitive positioning)

None of these should be built in v1. They're here only so that future-you doesn't
rebuild the schema to add them.
