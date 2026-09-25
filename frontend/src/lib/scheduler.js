import { getSetting, setSetting } from "./db";

/**
 * Real adaptive scheduling for the guided session, per the redesign doc's
 * "Today's Session (Highest Priority)" section - the previous behavior
 * ("It repeats the same words daily. Wrong.") was WordStep.jsx and
 * SentenceStep.jsx hard-selecting the same fixed items on every load, and
 * SoundTargetStep.jsx falling back to the same thing until 5+ history rows
 * existed. This module is the actual spaced-repetition rule the doc
 * specifies, applied consistently across all three item-cycling steps.
 *
 * Persisted as one small JSON blob (existing getSetting/setSetting
 * key-value store, same pattern as lib/streaks.js) keyed by normalized
 * item text:
 *   { attempts, bestScore, lastPracticedDate, consecutiveSuccesses, dueDate }
 *
 * Scheduling rule (exact from the doc):
 *   100%        -> not due again for 7 days  ("never this week")
 *   90-99%      -> due again in 3 days
 *   70-89%      -> due again tomorrow
 *   below 70%   -> due again today (still eligible to reappear this session)
 */

const KEY = "svara.scheduler";

function normalize(text) {
  return (text || "").trim().toLowerCase();
}

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

/** Pure - exported so it can be reasoned about/tested independently of storage. */
export function nextDueDateFor(accuracyPct, fromDateKey = todayKey()) {
  const from = new Date(fromDateKey);
  let offsetDays;
  if (accuracyPct === 100) offsetDays = 7;
  else if (accuracyPct >= 90) offsetDays = 3;
  else if (accuracyPct >= 70) offsetDays = 1;
  else offsetDays = 0; // below 70% - still due today, per the doc
  const due = new Date(from);
  due.setDate(due.getDate() + offsetDays);
  return due.toISOString().slice(0, 10);
}

async function loadState() {
  return getSetting(KEY, {});
}

/**
 * Records one real attempt's result against an item and reschedules it.
 * Called once per item, right after that item's real accuracyPct comes
 * back - never before, never with a guessed number.
 */
export async function recordAttempt(itemText, accuracyPct) {
  if (typeof accuracyPct !== "number") return; // no real score - nothing to schedule from
  const key = normalize(itemText);
  if (!key) return;
  const state = await loadState();
  const prev = state[key] || { attempts: 0, bestScore: 0, consecutiveSuccesses: 0 };
  const today = todayKey();
  state[key] = {
    attempts: prev.attempts + 1,
    bestScore: Math.max(prev.bestScore, accuracyPct),
    lastPracticedDate: today,
    consecutiveSuccesses: accuracyPct >= 70 ? prev.consecutiveSuccesses + 1 : 0,
    dueDate: nextDueDateFor(accuracyPct, today),
  };
  await setSetting(KEY, state);
}

/**
 * Chooses today's items from a candidate pool, in priority order:
 *   1. Items never attempted before (real new content - the actual fix for
 *      "it repeats the same words daily", since a never-seen item is
 *      always due).
 *   2. Items whose dueDate has arrived (overdue first, then lowest
 *      bestScore first - the words still being learned surface before
 *      ones that are merely due for a refresher).
 * Items not yet due (e.g. a word scored 100% three days ago) are excluded,
 * UNLESS the pool doesn't have enough eligible items to fill `count` - in
 * that case the least-recently-due items are used as a fallback so a
 * session is never short a step's worth of content ("never stuck").
 */
export async function pickSessionItems(pool, count = 3) {
  const state = await loadState();
  const today = todayKey();

  const unseen = [];
  const due = [];
  const notYetDue = [];

  for (const item of pool) {
    const key = normalize(item);
    const rec = state[key];
    if (!rec) {
      unseen.push(item);
    } else if (rec.dueDate <= today) {
      due.push({ item, rec });
    } else {
      notYetDue.push({ item, rec });
    }
  }

  due.sort((a, b) => a.dueDate === b.dueDate ? a.rec.bestScore - b.rec.bestScore : (a.rec.dueDate < b.rec.dueDate ? -1 : 1));

  const chosen = [];
  // Mix new + due content rather than pure priority order, so a returning
  // patient with a big backlog of due words still meets fresh material -
  // and a first-time patient (all "unseen") gets simple variety instead of
  // array order every day.
  const shuffledUnseen = [...unseen].sort(() => Math.random() - 0.5);
  const dueItems = due.map((d) => d.item);

  for (let i = 0; chosen.length < count && (i < shuffledUnseen.length || i < dueItems.length); i++) {
    if (i < dueItems.length) chosen.push(dueItems[i]);
    if (chosen.length < count && i < shuffledUnseen.length) chosen.push(shuffledUnseen[i]);
  }

  if (chosen.length < count) {
    // Fallback: pool exhausted of due/unseen items (e.g. everything was
    // just practiced and scored well) - fill with the items due soonest
    // rather than leave the step short.
    const remaining = [...notYetDue].sort((a, b) => (a.rec.dueDate < b.rec.dueDate ? -1 : 1)).map((d) => d.item);
    for (const item of remaining) {
      if (chosen.length >= count) break;
      if (!chosen.includes(item)) chosen.push(item);
    }
  }

  return chosen.slice(0, count);
}
