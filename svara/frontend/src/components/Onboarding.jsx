import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Dumbbell, Mic, ChevronRight } from "lucide-react";

const SCREENS = [
  {
    icon: Sparkles,
    title: "Reconstruct your voice",
    body: "Record a sentence and hear it transcribed with a cleft-adapted speech model trained specifically on your speech patterns.",
  },
  {
    icon: Dumbbell,
    title: "Practice that adapts to you",
    body: "Phoneme drills, waveform comparisons, and a growing word bank — all built around the sounds that are hardest for you.",
  },
  {
    icon: Mic,
    title: "One last thing — microphone access",
    body: "Svara needs your microphone to record practice sessions. Nothing is sent anywhere without your say-so.",
    isPermissionScreen: true,
  },
];

export default function Onboarding({ onComplete }) {
  const [index, setIndex] = useState(0);
  const [micStatus, setMicStatus] = useState("idle"); // idle | requesting | granted | denied

  const screen = SCREENS[index];
  const isLast = index === SCREENS.length - 1;

  const requestMic = async () => {
    setMicStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop()); // just checking permission, not recording yet
      setMicStatus("granted");
    } catch {
      setMicStatus("denied");
    }
  };

  const handleNext = () => {
    if (isLast) {
      onComplete();
    } else {
      setIndex((i) => i + 1);
    }
  };

  const Icon = screen.icon;

  return (
    <div className="onboarding-shell">
      <div className="onboarding-skip-row">
        {!isLast && (
          <button className="onboarding-skip" onClick={onComplete}>
            Skip
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          className="onboarding-screen"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <div className="onboarding-icon-badge">
            <Icon className="w-8 h-8" />
          </div>
          <h2 className="onboarding-title">{screen.title}</h2>
          <p className="onboarding-body">{screen.body}</p>

          {screen.isPermissionScreen && (
            <div className="onboarding-permission-block">
              {micStatus === "idle" && (
                <button className="deck-add-btn" onClick={requestMic}>
                  Allow microphone access
                </button>
              )}
              {micStatus === "requesting" && <p className="exercise-sub">Requesting…</p>}
              {micStatus === "granted" && (
                <p className="upload-success">Microphone access granted ✓</p>
              )}
              {micStatus === "denied" && (
                <p className="mic-error">
                  Microphone access was denied. You can enable it later in your browser
                  settings — recording features won't work until then.
                </p>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="onboarding-dots">
        {SCREENS.map((_, i) => (
          <span key={i} className={`onboarding-dot${i === index ? " onboarding-dot-active" : ""}`} />
        ))}
      </div>

      <button className="onboarding-next-btn" onClick={handleNext}>
        {isLast ? "Get started" : "Next"}
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
