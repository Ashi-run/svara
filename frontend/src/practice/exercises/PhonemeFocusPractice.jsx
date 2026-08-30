import { useMemo, useState } from "react";
import sentences from "../../mock/sentences.json";
import { useRecorder } from "../../hooks/useRecorder";

const CATEGORIES = [
  {
    id: "glottal-stop",
    label: "Glottal Stops",
    description: "Plosives (p, b, t, d, k, g) replaced with a glottal catch.",
  },
  {
    id: "pharyngeal-fricative",
    label: "Pharyngeal Fricatives",
    description: "Sibilants (s, sh, z) produced further back in the throat.",
  },
  {
    id: "hypernasal-vowel",
    label: "Hypernasal Vowels",
    description: "Vowels with excess nasal resonance from incomplete VP closure.",
  },
];

export default function PhonemeFocusPractice({ onBack }) {
  const [category, setCategory] = useState(null);
  const [index, setIndex] = useState(0);
  const recorder = useRecorder();

  const filtered = useMemo(
    () => (category ? sentences.filter((s) => s.targetPhoneme === category) : []),
    [category]
  );

  const current = filtered[index];

  const chooseCategory = (id) => {
    setCategory(id);
    setIndex(0);
    recorder.reset();
  };

  const next = () => {
    recorder.reset();
    setIndex((i) => (i + 1) % filtered.length);
  };

  if (!category) {
    return (
      <div className="app-shell">
        <button className="back-btn" onClick={onBack}>
          ← Back to Practice
        </button>
        <h2>Target Phoneme Focus</h2>
        <p className="exercise-sub">
          Pick the compensatory error pattern to focus this session's practice on.
        </p>
        <div className="exercise-list">
          {CATEGORIES.map((c) => {
            const count = sentences.filter((s) => s.targetPhoneme === c.id).length;
            return (
              <button key={c.id} className="exercise-card" onClick={() => chooseCategory(c.id)}>
                <span className="exercise-title">
                  {c.label} <span className="category-count">({count} items)</span>
                </span>
                <span className="exercise-desc">{c.description}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={() => setCategory(null)}>
        ← Choose a different focus
      </button>
      <h2>{CATEGORIES.find((c) => c.id === category)?.label}</h2>
      <p className="exercise-sub">
        Item {index + 1} of {filtered.length}
      </p>

      <div className="sentence-card">
        <span className="sentence-label">Say this out loud</span>
        <p className="sentence-text">{current?.text}</p>
      </div>

      {recorder.micError && <p className="mic-error">{recorder.micError}</p>}

      {recorder.status === "idle" && <button onClick={recorder.start}>● Start recording</button>}
      {recorder.status === "recording" && (
        <button className="stop-btn" onClick={recorder.stop}>
          Stop
        </button>
      )}
      {recorder.status === "recorded" && recorder.audioURL && (
        <div className="recorded-preview">
          <audio src={recorder.audioURL} controls />
          <button className="rerecord-btn" onClick={recorder.reset}>
            Re-record
          </button>
        </div>
      )}

      <button onClick={next} disabled={filtered.length <= 1}>
        Next item
      </button>
    </div>
  );
}
