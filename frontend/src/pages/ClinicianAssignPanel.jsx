import { useEffect, useState } from "react";
import { getHomework, setHomework } from "../lib/clinicianHomework";
import { getAllSessionHistory } from "../lib/db";
import AttemptCard from "../components/AttemptCard";

// Common CLP-relevant sounds (bilabial, alveolar, sibilant) - a fixed
// starting set rather than every phoneme, kept short so this stays a quick
// tap-to-toggle panel rather than a form.
const SOUND_OPTIONS = ["p", "b", "m", "t", "d", "n", "k", "g", "s", "z", "sh"];

const FLAG_THRESHOLD = 60;

/**
 * Homework here is device-scoped, not multi-tenant: this app has no account
 * system, and the patient-facing Home screen already reads a single
 * clinicianHomework setting for "whoever uses this installation" (see
 * lib/patientId.js's own note about local device identity, not real
 * accounts). This panel assigns homework for that same local patient.
 */
export default function ClinicianAssignPanel({ navigate }) {  const [homework, setLocalHomework] = useState({ sounds: [], words: [], note: "" });
  const [wordInput, setWordInput] = useState("");
  const [saved, setSaved] = useState(false);
  const [flagged, setFlagged] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHomework().then(setLocalHomework);
    getAllSessionHistory()
      .then((rows) => {
        const list = rows
          .filter((r) => typeof r.accuracyPct === "number" && r.accuracyPct < FLAG_THRESHOLD)
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, 5);
        setFlagged(list);
      })
      .catch(() => setFlagged([]))
      .finally(() => setLoading(false));
  }, []);

  const toggleSound = (s) => {
    setSaved(false);
    setLocalHomework((h) => ({
      ...h,
      sounds: h.sounds.includes(s) ? h.sounds.filter((x) => x !== s) : [...h.sounds, s],
    }));
  };

  const addWord = () => {
    const w = wordInput.trim();
    if (!w) return;
    setSaved(false);
    setLocalHomework((h) => (h.words.includes(w) ? h : { ...h, words: [...h.words, w] }));
    setWordInput("");
  };

  const removeWord = (w) => {
    setSaved(false);
    setLocalHomework((h) => ({ ...h, words: h.words.filter((x) => x !== w) }));
  };

  const save = async () => {
    await setHomework(homework);
    setSaved(true);
  };

  return (
    <section className="analysis-card" style={{ marginBottom: 16 }}>
      <span className="sentence-label">Assign this week's targets</span>

      <p className="exercise-sub" style={{ margin: "8px 0 6px" }}>Target sounds</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
        {SOUND_OPTIONS.map((s) => (
          <button
            key={s}
            className={homework.sounds.includes(s) ? "deck-bank-word-added" : "deck-bank-word"}
            onClick={() => toggleSound(s)}
          >
            /{s}/
          </button>
        ))}
      </div>

      <p className="exercise-sub" style={{ margin: "0 0 6px" }}>Target words</p>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <input
          className="deck-input"
          value={wordInput}
          onChange={(e) => setWordInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addWord()}
          placeholder="e.g. pig, pencil"
        />
        <button className="recorder-btn" onClick={addWord}>Add</button>
      </div>
      {homework.words.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
          {homework.words.map((w) => (
            <button key={w} className="deck-bank-word-added" onClick={() => removeWord(w)} title="Remove">
              {w} ×
            </button>
          ))}
        </div>
      )}

      <p className="exercise-sub" style={{ margin: "0 0 6px" }}>Note for the patient (optional)</p>
      <textarea
        className="deck-input"
        style={{ width: "100%", minHeight: 60, resize: "vertical" }}
        value={homework.note}
        onChange={(e) => {
          setSaved(false);
          setLocalHomework((h) => ({ ...h, note: e.target.value }));
        }}
        placeholder="e.g. Focus on p and b at the start of words this week"
      />

      <button className="recorder-btn recorder-btn-primary" style={{ marginTop: 10 }} onClick={save}>
        Save targets
      </button>
      {saved && <span className="exercise-sub" style={{ marginLeft: 10 }}>Saved ✓</span>}

      <div style={{ marginTop: 20, borderTop: "1px solid #e3dfd6", paddingTop: 14 }}>
        <span className="sentence-label">Flagged recordings (below {FLAG_THRESHOLD}%)</span>
        {loading && <p className="exercise-sub" style={{ marginTop: 6 }}>Loading…</p>}
        {!loading && flagged.length === 0 && (
          <p className="exercise-sub" style={{ marginTop: 6 }}>Nothing flagged right now.</p>
        )}
        {!loading && flagged.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
            {flagged.map((entry, i) => (
              <AttemptCard key={entry.id || i} label={entry.exercise || "Recording"} entry={entry} />
            ))}
          </div>
        )}
      </div>

      {navigate && (
        <div style={{ marginTop: 20, borderTop: "1px solid #e3dfd6", paddingTop: 14 }}>
          <span className="sentence-label">Diagnostic tools (not patient-facing)</span>
          <p className="exercise-sub" style={{ margin: "6px 0 10px" }}>
            Moved out of the patient app per the redesign - use these for your own review only.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="recorder-btn" onClick={() => navigate("/practice/phoneme-review")}>
              Phoneme Error Breakdown
            </button>
            <button className="recorder-btn" onClick={() => navigate("/practice/hypernasality")}>
              Nasal Resonance Indicator
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
