/**
 * Real word-level diff between a target sentence and what was actually
 * recognized, via a standard LCS (longest common subsequence) alignment -
 * not a simulated/random pattern. Returns the recognized words tagged
 * 'match' or 'error' against the target.
 *
 * This is word-level, not phoneme/char-level like PhonemeReview's mock -
 * simpler and more robust for freeform Reconstruct input, where the
 * comparison text is often short and user-typed. Not claiming
 * phoneme-level precision here.
 */
export function wordLevelDiff(targetText, recognizedText) {
  const targetWords = targetText.trim().split(/\s+/).filter(Boolean).map((w) => w.toLowerCase());
  const recognizedWordsRaw = recognizedText.trim().split(/\s+/).filter(Boolean);
  const recognizedWords = recognizedWordsRaw.map((w) => w.toLowerCase());

  const n = targetWords.length;
  const m = recognizedWords.length;
  // Standard LCS table
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] =
        targetWords[i - 1] === recognizedWords[j - 1]
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }

  // Backtrack to find which recognized-word indices are part of the LCS (i.e. correct)
  const matchedRecognizedIdx = new Set();
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (targetWords[i - 1] === recognizedWords[j - 1]) {
      matchedRecognizedIdx.add(j - 1);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  const taggedWords = recognizedWordsRaw.map((word, idx) => ({
    word,
    status: matchedRecognizedIdx.has(idx) ? "match" : "error",
  }));

  const matchCount = matchedRecognizedIdx.size;
  const accuracyPct = n === 0 ? 0 : Math.round((matchCount / n) * 100);

  return { taggedWords, accuracyPct, matchCount, targetWordCount: n };
}
