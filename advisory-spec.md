# Runway — Advisory Specification

## Purpose

The advisory generator takes a user's cash-flow projection and produces a natural-language
summary: where they stand, what's coming, and if there's a shortfall, what options
they could consider.

This is the module that makes Runway useful beyond "here's a line chart of your
balance." It's also the module that directly parallels Focal OS's morning briefing
and email triage — structured data in, natural language out — so it's worth getting
right as practice.

## Design principles

**Honest about what it is.** The output is pattern-matching on arithmetic, framed
as observations about the user's own data. Not financial advice, not recommendations
with any professional weight. The framing is "here's what I see" and "you could
consider" — never "you should" or "do this."

**Structured input, grounded output.** The LLM never invents numbers. Every figure
in the output traces back to a value in the input. If the input doesn't contain a
number, the output doesn't mention that number.

**Short, useful, dismissable.** The advisory is a short paragraph with 2–3 concrete
options, not a wall of text. The user should be able to read it in 20 seconds and
act on it or not.

**Silence when there's nothing to say.** If everything's fine, the advisory should
say so in one sentence and stop. No padding, no fake concerns.

## The input

The advisory generator receives a single typed object:

```typescript
interface AdvisoryInput {
  userFirstName: string;
  asOfDate: string;                    // ISO date, "2025-04-22"
  currency: 'EUR';                     // locked in v1

  currentBalanceCents: number;
  safetyThresholdCents: number;

  projection: {
    horizonDays: number;               // typically 90
    lowestBalanceCents: number;
    lowestBalanceDate: string;         // ISO date
    endOfHorizonBalanceCents: number;
  };

  upcomingEvents: UpcomingEvent[];     // next 30 days, chronological
  shortfalls: Shortfall[];             // dates where balance < threshold
  outstandingInflows: UpcomingEvent[]; // expected inflows that could be chased
}

interface UpcomingEvent {
  name: string;                        // "Rent", "Salary"
  direction: 'inflow' | 'outflow';
  amountCents: number;
  occursOn: string;                    // ISO date
  isRecurring: boolean;
}

interface Shortfall {
  date: string;                        // ISO date
  balanceCents: number;                // projected balance at shortfall
  shortfallCents: number;              // how much below threshold
  precedingEvent?: UpcomingEvent;      // the event that tipped it over
}
```

Key design rule: all amounts are in cents (integers). Formatting to "€1,234.56"
happens at display time, not in the data.

## The output

```typescript
interface AdvisoryOutput {
  summaryText: string;                 // human-readable paragraph
  tone: 'all_clear' | 'informational' | 'attention_needed';
  suggestions: Suggestion[];           // 0-3 concrete options
  generatedAt: string;                 // ISO timestamp
  llmModel: string;
}

interface Suggestion {
  type: 'chase_inflow' | 'delay_outflow' | 'reduce_outflow' | 'awareness';
  description: string;                 // natural language
  relatedEventId?: string;             // if tied to a specific event
  estimatedImpactCents?: number;       // how much this would help
}
```

## Tone branches

Three possible tones, chosen by the generator based on the input:

### `all_clear`
No shortfalls, balance trending stable or positive.

Example output:
> "You're in good shape. Balance holds above your €500 threshold across the next 90
> days, with a low point of €1,247 on the 18th. Nothing needs attention."

One sentence. No suggestions. Done.

### `informational`
No shortfalls, but worth noting something (e.g. balance is trending down over time,
or there's a large outflow coming).

Example output:
> "You're tracking fine — lowest point is €842 on the 15th, above your threshold.
> Worth knowing: the €1,500 rent on the 1st and the €450 car insurance on the 12th
> are the biggest upcoming hits, and your balance dips most heavily in the week
> between them."

May include 0-1 awareness-type suggestions. No urgency.

### `attention_needed`
One or more shortfalls detected.

Example output:
> "You'll drop below your €500 threshold on the 15th — projected balance €180,
> which is €320 short. The main driver is the €450 car insurance on the 12th.
>
> Options:
> - Chase the €750 Revolut invoice that's been outstanding for 2 weeks
> - Delay the Netflix renewal (€16) and the Spotify renewal (€11) until after the 28th
> - Hold off on the €300 equipment purchase flagged for the 10th until after the salary lands"

Always includes 1-3 concrete suggestions tied to real events in the input.

## The prompt

The system prompt the backend sends to Claude (refined, but should be close to this):

```
You are generating a cash-flow summary for a single user, based only on the data
provided below. You are not a financial advisor. Your job is to describe what the
numbers show and offer options the user could consider.

Rules:
- Use only the data provided. Do not invent numbers, events, or scenarios.
- Frame suggestions as options ("you could", "one option is"), never as instructions
  ("you should", "do this").
- Do not give investment advice or recommend financial products.
- Be brief. Under 150 words for the summary paragraph.
- Use natural language. Format money as the user would read it (e.g. "€1,200"
  not "€1200.00" or "120000 cents").
- Dates in plain language where possible ("the 15th", "next Monday") rather than
  ISO format in user-facing text.
- If there are no shortfalls, say so briefly and stop. Do not invent concerns.
- If there are shortfalls, identify the specific event(s) driving them and offer
  2-3 concrete options based on the data provided.
- Only suggest chasing specific inflows that are listed as outstanding in the data.
- Only suggest delaying specific outflows that are listed in the upcoming events.
- Do not reference anything outside the provided data.

Input data:
{serialised AdvisoryInput as JSON}

Output as JSON matching this shape:
{
  "summary_text": "...",
  "tone": "all_clear" | "informational" | "attention_needed",
  "suggestions": [
    {
      "type": "chase_inflow" | "delay_outflow" | "reduce_outflow" | "awareness",
      "description": "...",
      "related_event_id": "..." (optional),
      "estimated_impact_cents": 12345 (optional)
    }
  ]
}

Return only the JSON object, no surrounding commentary.
```

## Validation after LLM response

Trust but verify. After the LLM returns, the backend runs these checks:

1. **JSON parses cleanly.** If not, retry once with a correction nudge.
2. **Tone matches data.** If `shortfalls.length > 0`, tone must be `attention_needed`.
   If the LLM says `all_clear` when there are shortfalls, override and regenerate.
3. **Suggestion references are real.** If a suggestion has `relatedEventId`, that ID
   must exist in the input. Drop suggestions with invented IDs.
4. **No obvious hallucinated numbers.** Parse money amounts from the summary text and
   check they appear in the input (allowing for formatting variation). If something's
   off, log it and flag the advisory for manual review but still show it (with a
   disclaimer) to the user.

Validation failures during dev should be logged prominently — they're bugs in the
prompt, not runtime errors to suppress.

## Fallback when Claude is unavailable

If the Anthropic API is down or rate-limited, fall back to template-based output:

```
const template = {
  all_clear: `You're in good shape. Balance holds above your €${threshold} threshold
    across the next ${horizon} days. Lowest point is €${lowest} on ${lowestDate}.`,

  attention_needed: `You'll drop below your €${threshold} threshold on ${shortfallDate}
    — projected balance €${balance}, which is €${gap} short. The main driver is the
    €${amount} ${name} on ${date}.`
};
```

No suggestions in fallback mode. Show the user a small note: "Detailed suggestions
are temporarily unavailable."

## Caching

Advisory outputs are cached per-user per-day. Regenerated when:

- A new day rolls over (daily scheduled job at 6am)
- The user adds, edits, or deletes an event
- The user manually requests a refresh (button in UI)
- An import completes

Cache key: `(user_id, generated_for_date)`. See `data-model.md` for the
`advisory_outputs` table structure.

## Testing

Write a small test harness that runs the generator against fixed input fixtures and
checks:

- Tone is correct for each fixture
- Mentioned amounts all appear in the input
- Mentioned event names all appear in the input
- Suggestions reference real event IDs
- Output is under 200 words

Fixtures should cover:
- All clear (no shortfalls)
- Informational (trending down but above threshold)
- Single small shortfall
- Large shortfall with multiple drivers
- Multiple shortfalls on different dates
- Edge case: shortfall on day 1 (immediate problem)
- Edge case: no upcoming events at all (brand new user)

These tests also serve as prompt quality checks — if the prompt is tweaked, run the
suite and see what changed.

## What success looks like

The advisory is working when:

- You read it and learn something you didn't already know (a shortfall you missed,
  an outflow you'd forgotten about)
- The suggestions are specific enough that you could act on them in under a minute
  (a named invoice to chase, a named subscription to delay)
- The tone matches the situation (no false alarms, no false reassurance)
- You find yourself checking the advisory instead of computing it yourself

If you find yourself skipping the advisory and going straight to the chart, the
advisory is failing. The chart is the raw truth; the advisory is the *interpretation*
of the truth. If the interpretation isn't adding value, it needs better input or
better prompts.

## Future extensions (not v1)

- **Multi-week trends.** "You've had three shortfalls this month vs. zero last month.
  Something's shifted."
- **Category awareness.** "Subscriptions are now €180/month, up from €130 six months
  ago."
- **Voice delivery.** Same pattern as Focal OS morning briefing — daily audio summary
  via WhatsApp.
- **Proactive nudges.** "You haven't been paid yet for the invoice that was due last
  week — want me to help draft a chase email?"

All deferred. Ship the basic advisory first.
