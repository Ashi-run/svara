/** Standard edit distance - used to compare a real transcription against
 *  two candidate words in the Minimal Pair Trainer, rather than requiring
 *  an exact string match (which would penalize minor ASR spelling noise
 *  unrelated to the actual sound the patient produced). */
export function levenshtein(a, b) {
  a = (a || "").toLowerCase().trim();
  b = (b || "").toLowerCase().trim();
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

/** Returns which of two candidate words the transcribed text is closer to. */
export function closerMatch(transcribed, wordA, wordB) {
  const distA = levenshtein(transcribed, wordA);
  const distB = levenshtein(transcribed, wordB);
  if (distA === distB) return null; // genuinely ambiguous - don't force a guess
  return distA < distB ? wordA : wordB;
}
