const KEY = "svara.customDeck";

export function getDeck() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

export function addWord(text) {
  const deck = getDeck();
  const entry = { id: Date.now(), text: text.trim() };
  const next = [...deck, entry];
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function removeWord(id) {
  const next = getDeck().filter((w) => w.id !== id);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
