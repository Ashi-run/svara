import { useMemo } from "react";

const CONFETTI_COLORS = [
  "var(--svara-coral)",
  "var(--svara-yellow)",
  "var(--svara-sky)",
  "var(--svara-lavender)",
  "var(--svara-mint)",
];

/**
 * Purely decorative CSS confetti burst - one shared implementation instead
 * of a copy per celebration moment (Session Summary, and now the Warm-up
 * success state). Piece positions are randomized once per mount via
 * useMemo, not re-randomized on every render.
 *
 * BUG FIX (reported): "the balloon slides toward the right after success."
 * Root cause was here, not in AvatarGame - this component's wrapper div
 * used to be `position: relative; width: 100%` with no `position:
 * absolute`, which made it a real flex ITEM inside AvatarGame's
 * `.balloon-stage` (a flex row). A same-row sibling that claims 100% width
 * pushes every flex item after it - in this case, the balloon - which is
 * exactly what looked like the balloon "sliding right" the instant confetti
 * mounted. (The same flex-row hero card in SessionSummaryStep had the
 * identical latent bug, just not yet reported because the icon it was
 * next to is small.) Real fix: take the confetti fully out of layout flow
 * with `position: absolute`, so it overlays its parent instead of
 * competing with it for flex space. AvatarGame's balloon now only ever
 * changes size/scale, never position, because nothing is pushing it.
 *
 * `durationMs`: total time the burst should read as "still falling" -
 * piece fall durations and start delays are spread across this whole
 * window (default 5.5s) instead of a single ~2s micro-burst, per "keep the
 * confetti/party poppers visible for the entire 5-6 seconds."
 */
export default function ConfettiBurst({ count = 24, durationMs = 5500 }) {
  const pieces = useMemo(() => {
    const fallMs = 1500; // one piece's own fall/fade animation length
    const maxDelayMs = Math.max(0, durationMs - fallMs);
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * (maxDelayMs / 1000),
      duration: (fallMs + Math.random() * 400) / 1000,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    }));
  }, [count, durationMs]);
  return (
    <div className="confetti-burst-layer" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  );
}
