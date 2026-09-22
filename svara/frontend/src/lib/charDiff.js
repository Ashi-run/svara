/**
 * Letter-level diff for single-word targets (redesign "Word Practice"
 * step: highlight the changed letter, e.g. target "bear" / heard "pear"
 * should mark the leading b/p). lib/wordDiff.js already does this at the
 * WORD level (for sentences) via LCS - this is the character-level
 * counterpart for the common case where target and recognized are each
 * one word.
 *
 * Real diff (classic edit-distance backtrace), not a guess - if the
 * recognized text is empty or clearly not comparable, callers should fall
 * back to the plain encouragement message rather than showing a
 * meaningless diff.
 */
export function charLevelDiff(targetWord, recognizedWord) {
  const target = (targetWord || "").toLowerCase();
  const heard = (recognizedWord || "").toLowerCase();
  const n = target.length;
  const m = heard.length;

  if (n === 0 || m === 0) {
    return { targetChars: target.split("").map((c) => ({ char: c, status: "match" })), matched: n === m };
  }

  // Standard Levenshtein DP table, then backtrace to tag each target
  // character as matched or substituted/deleted relative to `heard`.
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (target[i - 1] === heard[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const tags = new Array(n).fill("error");
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (target[i - 1] === heard[j - 1]) {
      tags[i - 1] = "match";
      i--;
      j--;
    } else if (dp[i][j] === dp[i - 1][j - 1] + 1) {
      tags[i - 1] = "error"; // substitution
      i--;
      j--;
    } else if (dp[i][j] === dp[i - 1][j] + 1) {
      tags[i - 1] = "error"; // deletion (target letter missing from heard)
      i--;
    } else {
      j--; // insertion in heard - doesn't consume a target letter
    }
  }
  while (i > 0) {
    tags[i - 1] = "error";
    i--;
  }

  return {
    targetChars: target.split("").map((c, idx) => ({ char: c, status: tags[idx] })),
    matched: target === heard,
  };
}
