/**
 * Spaced repetition scheduler (SM-2 family, Anki-style learning steps).
 * Pure function: given card state + rating + now, returns the next state.
 */
export type Rating = 1 | 2 | 3 | 4; // again | hard | good | easy
export type CardState = "new" | "learning" | "review" | "relearning";

export type SrsCard = {
  state: CardState;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
};

export type SrsResult = SrsCard & { dueAt: Date };

const MIN = 1 / 1440;
const MIN_EASE = 1.3;
const MAX_INTERVAL = 365;

export function schedule(card: SrsCard, rating: Rating, now: Date = new Date()): SrsResult {
  let { state, intervalDays, ease, reps, lapses } = card;
  reps += 1;
  let nextInterval: number;

  if (state === "new" || state === "learning" || state === "relearning") {
    const wasRelearning = state === "relearning";
    switch (rating) {
      case 1:
        // Forgotten again while relearning: the reduced interval stays for when it is finally remembered.
        if (wasRelearning) return finish({ state, intervalDays, ease, reps, lapses }, 10 * MIN, now);
        nextInterval = 10 * MIN;
        state = "learning";
        break;
      case 2:
        nextInterval = wasRelearning ? Math.max(1, intervalDays) : 0.5; // ~12h
        state = wasRelearning ? "review" : "learning";
        break;
      case 3:
        nextInterval = wasRelearning ? Math.max(1, intervalDays) : 1;
        state = "review";
        break;
      case 4:
        nextInterval = wasRelearning ? Math.max(2, intervalDays * 1.5) : 4;
        state = "review";
        ease += 0.15;
        break;
    }
  } else {
    // review
    switch (rating) {
      case 1:
        lapses += 1;
        ease = Math.max(MIN_EASE, ease - 0.2);
        state = "relearning";
        // keep a reduced interval for when the card graduates again
        intervalDays = Math.max(1, intervalDays * 0.5);
        nextInterval = 10 * MIN;
        return finish({ state, intervalDays, ease, reps, lapses }, nextInterval, now);
      case 2:
        ease = Math.max(MIN_EASE, ease - 0.15);
        nextInterval = Math.max(intervalDays + 1, intervalDays * 1.2);
        break;
      case 3:
        nextInterval = Math.max(intervalDays + 1, intervalDays * ease);
        break;
      case 4:
        ease += 0.15;
        nextInterval = Math.max(intervalDays + 2, intervalDays * ease * 1.3);
        break;
    }
  }
  nextInterval = Math.min(MAX_INTERVAL, nextInterval);
  return finish({ state, intervalDays: nextInterval, ease, reps, lapses }, nextInterval, now);
}

function finish(card: SrsCard, intervalDays: number, now: Date): SrsResult {
  return {
    ...card,
    ease: Math.round(card.ease * 100) / 100,
    dueAt: new Date(now.getTime() + intervalDays * 864e5),
  };
}

/** Human-readable preview of the next interval for each rating button. */
export function previewIntervals(card: SrsCard, now = new Date()): Record<Rating, number> {
  return {
    1: (schedule(card, 1, now).dueAt.getTime() - now.getTime()) / 864e5,
    2: (schedule(card, 2, now).dueAt.getTime() - now.getTime()) / 864e5,
    3: (schedule(card, 3, now).dueAt.getTime() - now.getTime()) / 864e5,
    4: (schedule(card, 4, now).dueAt.getTime() - now.getTime()) / 864e5,
  };
}

export function formatInterval(days: number): string {
  if (days < 1 / 24) return `${Math.max(1, Math.round(days * 1440))} דק׳`;
  if (days < 1) return `${Math.round(days * 24)} ש׳`;
  if (days < 1.5) return "יום";
  if (days < 2.5) return "יומיים";
  if (days < 30) return `${Math.round(days)} ימים`;
  if (days < 365) return `${Math.round(days / 30)} חו׳`;
  return `${(days / 365).toFixed(1)} שנים`;
}
