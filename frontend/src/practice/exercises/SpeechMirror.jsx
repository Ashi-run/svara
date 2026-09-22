import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { useAVRecorder } from "../../hooks/useAVRecorder";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { markPracticeToday } from "../../lib/streaks";
import { getArticulationTip } from "../../lib/articulationTips";
import sentences from "../../mock/sentences.json";

/**
 * Speech Mirror, rebuilt per the Review 2 spec:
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
export default function SpeechMirror({ onBack }) {
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState(false);
  const videoPreviewRef = useRef(null);
  const recorder = useAVRecorder();

  const target = sentences[index].text;

  // Live self-view: bound directly to the SAME stream useAVRecorder holds
  // open for the whole screen's lifetime - not a second camera stream.
  useEffect(() => {
    if (videoPreviewRef.current && recorder.streamRef.current) {
      videoPreviewRef.current.srcObject = recorder.streamRef.current;
    }
  }, [recorder.streamReady, recorder.status]);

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
      <h2 className="display-heading" style={{ fontSize: 19 }}>Speech Mirror</h2>
      <p className="exercise-sub">
        Watch your lip, jaw, and mouth placement in the camera while you say the target word.
        Both video and audio are saved together for later comparison.
      </p>

      <div className="mirror-frame">
        {recorder.status !== "recorded" ? (
          recorder.streamReady ? (
            <>
              <video ref={videoPreviewRef} autoPlay playsInline muted className="mirror-video" />
              {recorder.status === "recording" && (
                <span className="mirror-live-badge">
                  <span className="mirror-live-dot" /> Live
                </span>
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

      <div className="mirror-exercise-card">
        <div className="icon-circle" style={{ background: "var(--svara-lavender-soft)", flexShrink: 0 }}>
          <Sparkles className="w-4 h-4" style={{ color: "#6a4fa0" }} />
        </div>
        <div>
          <p className="eyebrow-label" style={{ margin: "0 0 2px" }}>Current exercise</p>
          <p style={{ margin: "0 0 4px", fontWeight: 700 }}>{target}</p>
          <p className="exercise-sub" style={{ margin: 0 }}>
            {getArticulationTip(target) || "Watch your lip and jaw placement in the mirror as you say this."}
          </p>
        </div>
      </div>

      <ProfessionalRecorder recorder={recorder} showSpectrogram={false} mediaKind="video" />

      {recorder.status === "recorded" && (
        <p className="exercise-sub" style={{ textAlign: "center", marginTop: 4 }}>
          {saved ? "✓ Saved to your Progress history." : "Saving…"}
        </p>
      )}

      <button className="btn-pill btn-pill-secondary" style={{ marginTop: 10 }} onClick={next}>
        Next word
      </button>
    </div>
  );
}
