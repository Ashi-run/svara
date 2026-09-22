import { useEffect, useRef, useState } from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { useAVRecorder } from "../../hooks/useAVRecorder";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import { addSessionResult, getAllSessionHistory } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { markPracticeToday, getStreakState } from "../../lib/streaks";
import { getArticulationTip } from "../../lib/articulationTips";
import { PATTERN_META } from "../../lib/practiceLibraryData";
import { getTipForToday } from "../../lib/proTips";
import sentences from "../../mock/sentences.json";

const OVERLAY_MODES = [
  { id: "off", label: "Off" },
  { id: "lips", label: "Lip Outline" },
  { id: "jaw", label: "Jaw Opening" },
  { id: "smile", label: "Smile Guide" },
];

/**
 * Static alignment guides the patient lines their own face up to - NOT
 * real-time face tracking. Building actual face-landmark detection (e.g. a
 * MediaPipe FaceMesh model, locating real lip/jaw points frame-by-frame)
 * is a much larger feature that needs an on-device ML model this project
 * doesn't currently ship or have a way to validate in this environment -
 * shipping a fake "tracking" overlay that doesn't really track anything
 * would be exactly the kind of dishonest UI this whole redesign is trying
 * to remove. A fixed guide the patient positions themselves against is a
 * real, common, honest technique in mirror-practice therapy tools.
 */
function MirrorOverlay({ mode }) {
  if (mode === "off") return null;
  return (
    <svg className="mirror-overlay-svg" viewBox="0 0 300 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {mode === "lips" && (
        <>
          <ellipse cx="150" cy="190" rx="46" ry="26" fill="none" stroke="white" strokeWidth="2.5" strokeDasharray="6 5" opacity="0.85" />
          <path d="M 108 190 Q 150 178 192 190" fill="none" stroke="white" strokeWidth="2" opacity="0.6" />
          <line x1="150" y1="164" x2="150" y2="216" stroke="white" strokeWidth="1.5" strokeDasharray="2 4" opacity="0.5" />
        </>
      )}
      {mode === "jaw" && (
        <>
          <line x1="112" y1="168" x2="188" y2="168" stroke="white" strokeWidth="2" strokeDasharray="6 5" opacity="0.55" />
          <line x1="150" y1="168" x2="150" y2="228" stroke="white" strokeWidth="2.5" opacity="0.85" markerEnd="url(#mirrorArrow)" />
          <path d="M 118 226 Q 150 244 182 226" fill="none" stroke="white" strokeWidth="2.5" opacity="0.85" />
          <defs>
            <marker id="mirrorArrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="white" opacity="0.85" />
            </marker>
          </defs>
        </>
      )}
      {mode === "smile" && (
        <>
          <path d="M 100 196 Q 150 168 200 196" fill="none" stroke="white" strokeWidth="2.5" opacity="0.85" />
          <circle cx="100" cy="196" r="4" fill="white" opacity="0.85" />
          <circle cx="200" cy="196" r="4" fill="white" opacity="0.85" />
        </>
      )}
    </svg>
  );
}

/**
 * Speech Mirror. Recording pipeline is unchanged from the previous batch
 * (see notes below) - this pass adds real alignment-guide overlays (lip
 * outline / jaw opening / smile guide - see MirrorOverlay above) and a
 * link into the existing Day-1-vs-Latest comparison screen
 * (WordDetailPage, via RecordingComparison's same grouping) once this
 * target has more than one saved attempt - reusing that real
 * infrastructure rather than building a second, separate comparison view.
 * AttemptCard.jsx already renders either audio or video generically, so a
 * Speech Mirror video attempt slots into that same comparison for free.
 *
 *  - ONE getUserMedia call for camera+mic together (useAVRecorder), not a
 *    video-only stream plus a separate audio-only stream.
 *  - Camera preview appears the moment the screen opens, before recording.
 *  - Recording captures BOTH video and audio into a single file and saves
 *    both (as one video blob with an embedded audio track - there is no
 *    lossless way to record two physically separate files from one take
 *    without re-muxing, and a single synced file is strictly more useful
 *    for later side-by-side review anyway).
 *  - Waveform only, no spectrogram (spectrogram is reserved for Voice
 *    Reconstruction per the spec).
 */
export default function SpeechMirror({ onBack, navigate }) {
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState(false);
  const [overlayMode, setOverlayMode] = useState("lips");
  const [pastAttempts, setPastAttempts] = useState(0);
  const videoPreviewRef = useRef(null);
  const recorder = useAVRecorder();
  const streak = getStreakState();

  const item = sentences[index];
  const target = item.text;
  const patternMeta = PATTERN_META[item.targetPhoneme];
  // Real tip, in priority order: a word-specific articulation cue if this
  // exact target is in practiceDecks.json, else the real description of
  // this item's compensatory-error pattern, else the shared rotating tip -
  // never a made-up per-word cue.
  const tip = getArticulationTip(target) || patternMeta?.description || getTipForToday();

  // Live self-view: bound directly to the SAME stream useAVRecorder holds
  // open for the whole screen's lifetime - not a second camera stream.
  useEffect(() => {
    if (videoPreviewRef.current && recorder.streamRef.current) {
      videoPreviewRef.current.srcObject = recorder.streamRef.current;
    }
  }, [recorder.streamReady, recorder.status]);

  const checkPastAttempts = async (targetText) => {
    try {
      const history = await getAllSessionHistory();
      const key = (targetText || "").trim().toLowerCase();
      const count = history.filter((r) => (r.targetText || r.promptText || "").trim().toLowerCase() === key).length;
      setPastAttempts(count);
    } catch {
      setPastAttempts(0);
    }
  };

  useEffect(() => {
    checkPastAttempts(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const saveTake = async () => {
    if (!recorder.blobRef.current || saved) return;
    const patientId = await getOrCreatePatientId();
    await addSessionResult({
      patientId,
      exercise: "Speech Mirror",
      promptText: target,
      targetText: target,
      videoBlob: recorder.blobRef.current,
      durationSec: recorder.elapsed,
    }).catch(() => {});
    markPracticeToday();
    setSaved(true);
    checkPastAttempts(target);
  };

  useEffect(() => {
    if (recorder.status === "recorded") saveTake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status]);

  const next = () => {
    recorder.reset();
    setSaved(false);
    setIndex((i) => (i + 1) % sentences.length);
  };

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2 className="session-header-title" style={{ fontSize: 20 }}>
        Speech Mirror
      </h2>
      <p className="exercise-sub">
        Watch your lip, jaw, and mouth placement in the camera while you say the target word.
        Both video and audio are saved together for later comparison.
      </p>

      <div className="mirror-frame">
        {recorder.status !== "recorded" ? (
          recorder.streamReady ? (
            <>
              <video ref={videoPreviewRef} autoPlay playsInline muted className="mirror-video" />
              <MirrorOverlay mode={overlayMode} />
              {recorder.status === "recording" && (
                <span className="mirror-live-badge">
                  <span className="mirror-live-dot" /> Live
                </span>
              )}
              {streak?.currentStreak > 0 && (
                <span className="mirror-streak-badge">🔥 {streak.currentStreak}-day streak</span>
              )}
              <span className="mirror-word-overlay">Say: "{target}"</span>
            </>
          ) : (
            <div className="mirror-placeholder">
              {recorder.micError ? recorder.micError : "Starting camera…"}
            </div>
          )
        ) : (
          <div className="mirror-placeholder mirror-placeholder-done">
            Take saved — review it below
          </div>
        )}
      </div>

      <div className="mirror-overlay-toggle">
        {OVERLAY_MODES.map((m) => (
          <button
            key={m.id}
            className={`mirror-overlay-btn${overlayMode === m.id ? " mirror-overlay-btn-active" : ""}`}
            onClick={() => setOverlayMode(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <ProfessionalRecorder recorder={recorder} showSpectrogram={false} mediaKind="video" />

      {recorder.status === "recorded" && (
        <p className="exercise-sub" style={{ textAlign: "center", marginTop: 4 }}>
          {saved ? "✓ Saved to your Progress history." : "Saving…"}
        </p>
      )}

      {saved && pastAttempts >= 2 && navigate && (
        <button
          className="analysis-suggested-row"
          style={{ marginTop: 10 }}
          onClick={() => navigate(`/progress/word/${encodeURIComponent(target)}`)}
        >
          <span className="analysis-suggested-icon">
            <Sparkles className="w-4 h-4" />
          </span>
          <span style={{ flex: 1 }}>
            <span className="analysis-suggested-title">Compare with past attempts</span>
            <span className="analysis-suggested-sub">
              {pastAttempts} real recordings of "{target}" — see Day 1 vs. today
            </span>
          </span>
          <ArrowRight className="w-4 h-4" style={{ color: "#5c8f80" }} />
        </button>
      )}

      <div className="step-instruction-card" style={{ marginTop: 18 }}>
        <span className="step-instruction-icon">
          <Sparkles className="w-4 h-4" />
        </span>
        <div>
          <p className="step-instruction-title">Current Exercise{patternMeta ? `: ${patternMeta.label}` : ""}</p>
          <p className="step-instruction-body">{tip}</p>
        </div>
      </div>

      <button className="recorder-btn recorder-btn-primary" onClick={next}>
        Next word
      </button>
    </div>
  );
}
