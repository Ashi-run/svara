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
 */
export default function ConfettiBurst({ count = 24 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.4,
        duration: 1.4 + Math.random() * 0.9,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })),
    [count]
  );
  return (
    <div style={{ position: "relative", width: "100%", height: 0, overflow: "visible" }} aria-hidden="true">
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
