import { useState } from "react";
import { CheckCircle2, Mic } from "lucide-react";
import { useRecorder } from "../../hooks/useRecorder";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import { enrollVoice } from "../../lib/voiceApi";

const PROMPTS = [
  "My voice is clear, steady, and strong today.",
  "I am practicing every sound one step at a time.",
  "The bright blue bird flew over the quiet garden.",
  "Speech practice helps me share my ideas with confidence.",
];

export default function VoiceEnrollment({ onBack }) {
  const recorder = useRecorder();
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState(null);
  const [profile, setProfile] = useState(null);

  const saveVoice = async () => {
    if (!recorder.blobRef.current) return;
    setStatus("saving");
    setMessage(null);
    try {
      const result = await enrollVoice(recorder.blobRef.current);
      setProfile(result);
      setStatus("saved");
    } catch (error) {
      setStatus("error");
      setMessage(error.message || "Could not save your voice.");
    }
  };

  const retake = () => {
    setProfile(null);
    setMessage(null);
    setStatus("idle");
    recorder.reset();
  };

  return (
    <div className="app-shell">
      {onBack && <button className="back-btn" onClick={onBack}>← Back to Practice</button>}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <Mic className="w-7 h-7" style={{ color: "var(--svara-coral)" }} />
        <h2 style={{ margin: 0 }}>Enroll My Voice</h2>
      </div>
      <p className="exercise-sub">
        Read all four sentences naturally. This clear 10–30 second recording becomes your
        private voice reference for reconstruction.
      </p>

      <div className="sentence-card" style={{ marginBottom: 12 }}>
        <span className="sentence-label">Please read these sentences</span>
        <ol style={{ margin: "8px 0 0", paddingLeft: 22 }}>
          {PROMPTS.map((prompt) => <li key={prompt} style={{ marginBottom: 6 }}>{prompt}</li>)}
        </ol>
      </div>

      {status !== "saved" && (
        <ProfessionalRecorder
          recorder={recorder}
          autoStart
          autoStop
          autoStopSilenceMs={5000}
          autoStopNoSpeechMs={5000}
          autoStopMaxMs={30000}
        />
      )}

      {recorder.status === "recorded" && status !== "saved" && (
        <button
          className="recorder-btn recorder-btn-primary"
          style={{ marginTop: 8 }}
          onClick={saveVoice}
          disabled={status === "saving"}
        >
          {status === "saving" ? "Saving your voice…" : "Save my voice"}
        </button>
      )}

      {status === "error" && <p className="mic-error">{message}</p>}
      {status === "saved" && profile && (
        <div className="analysis-card" style={{ marginTop: 12 }}>
          <CheckCircle2 className="w-6 h-6" style={{ color: "var(--svara-emerald)" }} />
          <p style={{ margin: "8px 0 4px" }}>Your voice is enrolled successfully.</p>
          <p className="exercise-sub" style={{ margin: 0 }}>
            Saved reference length: {profile.seconds}s. You can now use Voice Reconstruction.
          </p>
          <button className="recorder-btn" style={{ marginTop: 10 }} onClick={retake}>
            Record a new voice reference
          </button>
        </div>
      )}
    </div>
  );
}
