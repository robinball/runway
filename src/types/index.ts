// Enums
export type EventDirection = 'inflow' | 'outflow';
export type EventRecurrence = 'one_off' | 'weekly' | 'fortnightly' | 'monthly' | 'yearly';
export type AdvisoryTone = 'all_clear' | 'informational' | 'attention_needed';
export type SuggestionType = 'chase_inflow' | 'delay_outflow' | 'reduce_outflow' | 'awareness';
export type ImportStatus = 'pending' | 'processed' | 'failed';

// Domain models
export interface Profile {
  id: string; // UUID
  displayName?: string;
  safetyThresholdCents: number;
  currency: 'EUR';
  createdAt: string;
  updatedAt: string;
}

export interface Account {
  id: string; // UUID
  userId: string; // UUID
  name: string;
  currentBalanceCents: number;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Event {
  id: string; // UUID
  userId: string; // UUID
  accountId: string; // UUID
  name: string;
  direction: EventDirection;
  amountCents: number;
  firstOccursOn: string; // ISO date: YYYY-MM-DD
  recurrence: EventRecurrence;
  recurrenceEndOn?: string | null; // ISO date
  isActive: boolean;
  notes?: string;
  importedFromCsvId?: string | null; // UUID
  createdAt: string;
  updatedAt: string;
}

export interface Projection {
  id: string; // UUID
  userId: string; // UUID
  accountId: string; // UUID
  generatedAt: string;
  horizonDays: number;
  dailyBalances: DailyBalance[];
  shortfallDates: Shortfall[];
  lowestBalanceCents: number;
  lowestBalanceDate: string; // ISO date
  createdAt: string;
}

export interface DailyBalance {
  date: string; // ISO date
  endOfDayBalanceCents: number;
  events: EventOccurrence[];
}

export interface EventOccurrence {
  eventId: string;
  name: string;
  direction: EventDirection;
  amountCents: number;
}

export interface Shortfall {
  date: string; // ISO date
  balanceCents: number;
  shortfallCents: number;
}

export interface AdvisoryOutput {
  id: string; // UUID
  userId: string; // UUID
  generatedAt: string;
  generatedForDate: string; // ISO date
  projectionId?: string | null; // UUID
  summaryText: string;
  suggestions: Suggestion[];
  llmModel: string;
  llmInputTokens?: number;
  llmOutputTokens?: number;
  createdAt: string;
}

export interface Suggestion {
  type: SuggestionType;
  description: string;
  relatedEventId?: string;
  estimatedImpactCents?: number;
}

export interface Import {
  id: string; // UUID
  userId: string; // UUID
  accountId: string; // UUID
  filename: string;
  bankFormat: string;
  status: ImportStatus;
  rowsTotal?: number;
  rowsImported?: number;
  rowsSkippedDuplicate?: number;
  rowsFailed?: number;
  errorMessage?: string;
  rawFileStoragePath?: string;
  createdAt: string;
  processedAt?: string;
}

// Advisory input/output
export interface AdvisoryInput {
  userFirstName: string;
  asOfDate: string; // ISO date
  currency: 'EUR';
  currentBalanceCents: number;
  safetyThresholdCents: number;
  projection: {
    horizonDays: number;
    lowestBalanceCents: number;
    lowestBalanceDate: string; // ISO date
    endOfHorizonBalanceCents: number;
  };
  upcomingEvents: UpcomingEvent[];
  shortfalls: Shortfall[];
  outstandingInflows: UpcomingEvent[];
}

export interface UpcomingEvent {
  name: string;
  direction: EventDirection;
  amountCents: number;
  occursOn: string; // ISO date
  isRecurring: boolean;
}
