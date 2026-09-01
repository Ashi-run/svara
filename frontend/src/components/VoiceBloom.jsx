import { motion } from "framer-motion";

const PETAL_COUNT = 6;

/**
 * Renders `PETAL_COUNT` petals radially around the mic button. `volume` is
 * the real RMS value (0-1) from useRealtimeAudioAnalysis - petals expand
 * and brighten with actual live amplitude while recording, and settle back
 * to a small static bud the rest of the time. Every frame's scale is
 * driven by the real analysed number passed in, not a canned loop.
 */
export default function VoiceBloom({ volume = 0, active = false }) {
  const petals = Array.from({ length: PETAL_COUNT });

  return (
    <div className="voice-bloom" aria-hidden="true">
      {petals.map((_, i) => {
        const angle = (360 / PETAL_COUNT) * i;
        const extend = active ? 18 + volume * 26 : 6;
        return (
          <motion.span
            key={i}
            className="voice-bloom-petal"
            style={{ "--angle": `${angle}deg` }}
            animate={{
              scaleY: active ? 1 + volume * 0.9 : 0.55,
              opacity: active ? 0.35 + volume * 0.5 : 0.22,
              translateY: -extend,
            }}
            transition={{ duration: 0.12, ease: "easeOut" }}
          />
        );
      })}
    </div>
  );
}
