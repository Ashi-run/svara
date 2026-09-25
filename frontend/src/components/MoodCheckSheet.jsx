import { motion, AnimatePresence } from "framer-motion";

const MOOD_SCALE = [
  { value: 1, emoji: "😣", label: "Struggling" },
  { value: 2, emoji: "😕", label: "Not great" },
  { value: 3, emoji: "😐", label: "Okay" },
  { value: 4, emoji: "🙂", label: "Good" },
  { value: 5, emoji: "😄", label: "Great" },
];

/**
 * `when`: "morning" -> "How does your voice feel today?"
 *         "evening" -> "How does your voice feel now?"
 * `onAnswer(value)`: value is 1-5 (MOOD_SCALE) or "skipped".
 */
export default function MoodCheckSheet({ open, when, onAnswer }) {
  const prompt = when === "evening" ? "How does your voice feel now?" : "How does your voice feel today?";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="mood-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => onAnswer("skipped")}
          />
          <motion.div
            className="mood-sheet"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            role="dialog"
            aria-label="Voice mood check-in"
          >
            <span className="mood-sheet-handle" />
            <p className="mood-sheet-prompt">{prompt}</p>
            <div className="mood-sheet-scale">
              {MOOD_SCALE.map((opt) => (
                <button key={opt.value} className="mood-sheet-emoji" onClick={() => onAnswer(opt.value)} aria-label={opt.label}>
                  <span>{opt.emoji}</span>
                  <span className="mood-sheet-emoji-label">{opt.label}</span>
                </button>
              ))}
            </div>
            <button className="mood-sheet-skip" onClick={() => onAnswer("skipped")}>
              Not now
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
