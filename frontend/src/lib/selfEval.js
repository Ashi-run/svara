const KEY = "svara.selfEval";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

/**
 * `phase`: "pre" (morning/before-practice check) or "post"
 * (after-practice check). `score` is 1-5, or the string "skipped" if the
 * patient dismissed the prompt without answering - tracked distinctly from
 * "never asked" so the bottom sheet doesn't nag again the same day, without
 * inventing a fake rating. See components/MoodCheckSheet.jsx for the UI and
 * hasRatedToday() below for the "should we even show the prompt" check.
 */
export function saveRating(phase, score) {
  const all = readAll();
  const today = todayStr();
  all[today] = { ...all[today], [phase]: score };
  localStorage.setItem(KEY, JSON.stringify(all));
  return all[today];
}

export function getTodayRatings() {
  return readAll()[todayStr()] || {};
}

export function getAllRatings() {
  return readAll();
}

/** True once `phase` has been either answered or explicitly skipped today. */
export function hasRatedToday(phase) {
  return getTodayRatings()[phase] !== undefined;
}

/** Last 7 days of real entries, oldest first - for a future weekly-trend view. */
export function getWeeklyRatings() {
  const all = readAll();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, ...all[key] });
  }
  return days;
}
