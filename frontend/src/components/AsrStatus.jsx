/**
 * Shared visible-loading + friendly-error UI for anywhere a recording gets
 * sent to api.analyzeRecording(). Added because inference now goes over the
 * ngrok tunnel instead of localhost - a real network round-trip, so a slow
 * or dropped request needs to look like "the app is waiting on the
 * network," not like a frozen or broken game.
 *
 * - `analyzing`: shows a spinner + label.
 * - `error`: shows the real error message (from api.js's fetchWithTimeout -
 *   already says "timed out" vs a specific backend error, not fabricated)
 *   plus a Retry button, when `onRetry` is passed. If a caller has its own
 *   auto-retry-then-give-up flow (WordPracticeCore), pass onRetry only once
 *   that's exhausted, so this is the final, user-driven retry - not a
 *   competing one.
 */
export default function AsrStatus({ analyzing, label = "Listening…", error, onRetry }) {
  if (analyzing) {
    return (
      <div className="asr-status-row">
        <span className="asr-spinner" role="status" aria-label="Analyzing recording" />
        <p className="exercise-sub">{label}</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="asr-error-box" role="alert">
        <p>{error}</p>
        {onRetry && (
          <button type="button" className="asr-retry-btn" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }
  return null;
}
