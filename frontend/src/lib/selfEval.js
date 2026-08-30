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
