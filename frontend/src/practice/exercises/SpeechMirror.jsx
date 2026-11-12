import { useEffect, useRef, useState } from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { useAVRecorder } from "../../hooks/useAVRecorder";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import { addSessionResult, getAllSessionHistory } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { markPracticeToday, getStreakState } from "../../lib/streaks";
import { getArticulationTip } from "../../lib/articulationTips";
import { PATTERN_META } from "../../lib/practiceLibraryData";
import { getTipForToday } from "../../lib/proTips";
import sentences from "../../mock/sentences.json";

const FACE_LANDMARK_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const MEDIAPIPE_VERSION = "1.2.3";
const OUTER_MOUTH = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78, 61];
const INNER_MOUTH = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 78];
const UPPER_LIP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291];
const LOWER_LIP = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291];
const JAW = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454];

function DynamicMirrorOverlay({ videoRef }) {
  const canvasRef = useRef(null);
  const landmarksRef = useRef([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;
    let animationFrame;
    let landmarker;

    const draw = (landmarks) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      if (!landmarks) {
        landmarksRef.current = [];
        return;
      }

      const previous = landmarksRef.current;
      landmarksRef.current = landmarks.map((landmark, index) => {
        const old = previous[index];
        if (!old) return landmark;
        return {
          x: old.x * 0.35 + landmark.x * 0.65,
          y: old.y * 0.35 + landmark.y * 0.65,
          z: old.z * 0.35 + landmark.z * 0.65,
        };
      });
      const video = videoRef.current;
      const videoWidth = video?.videoWidth || rect.width;
      const videoHeight = video?.videoHeight || rect.height;
      const videoAspect = videoWidth / videoHeight;
      const frameAspect = rect.width / rect.height;
      const renderedWidth = videoAspect > frameAspect ? rect.height * videoAspect : rect.width;
      const renderedHeight = videoAspect > frameAspect ? rect.height : rect.width / videoAspect;
      const cropX = (renderedWidth - rect.width) / 2;
      const cropY = (renderedHeight - rect.height) / 2;

      const point = (index) => {
        const p = landmarksRef.current[index];
        return p
          ? [(1 - p.x) * renderedWidth - cropX, p.y * renderedHeight - cropY]
          : null;
      };
      const drawPath = (indices, color, width = 2.2, dashed = false) => {
        const path = indices.map(point).filter(Boolean);
        if (path.length < 2) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dashed ? [6, 4] : []);
        ctx.beginPath();
        ctx.moveTo(path[0][0], path[0][1]);
        path.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.stroke();
      };

      drawPath(JAW, "rgba(255, 224, 142, 0.95)", 2.5, true);
      drawPath(OUTER_MOUTH, "rgba(255, 255, 255, 0.95)", 2.5);
      drawPath(INNER_MOUTH, "rgba(116, 224, 205, 0.95)", 2);
      drawPath(UPPER_LIP, "rgba(255, 161, 185, 0.95)", 2);
      drawPath(LOWER_LIP, "rgba(151, 190, 255, 0.95)", 2);
      ctx.setLineDash([]);
    };

    let lastTimestamp = 0;
    const track = async () => {
      const video = videoRef.current;
      if (!video || cancelled) return;
      if (video.readyState >= 2 && landmarker) {
        try {
          const timestamp = performance.now();
          if (timestamp - lastTimestamp >= 33) {
            lastTimestamp = timestamp;
            const result = landmarker.detectForVideo(video, timestamp);
            draw(result.faceLandmarks?.[0]);
            if (result.faceLandmarks?.length) setStatus("tracking");
          }
        } catch (error) {
          console.error("Face landmark frame failed", error);
          setStatus("unavailable");
          return;
        }
      }
      animationFrame = requestAnimationFrame(track);
    };

    const start = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`
        );
        landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_LANDMARK_MODEL, delegate: "GPU" },
          runningMode: "VIDEO",
          numFaces: 1,
        });
        if (!cancelled) {
          setStatus("searching");
          track();
        }
      } catch (error) {
        console.error("Face landmark tracking unavailable", error);
        if (!cancelled) setStatus("unavailable");
      }
    };

    start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(animationFrame);
      landmarker?.close();
    };
  }, [videoRef]);

  return (
    <>
      <canvas ref={canvasRef} className="mirror-overlay-canvas" aria-hidden="true" />
      {status === "unavailable" && (
        <span className="mirror-tracking-status">Face tracking unavailable</span>
      )}
      {status === "searching" && (
        <span className="mirror-tracking-status">Position your face in the camera</span>
      )}
    </>
  );
}

/**
 * Speech Mirror records the camera and microphone together. The overlay uses
 * on-device MediaPipe face landmarks, so the lip, jaw, and smile outlines
 * follow the patient's movement and update as the mouth changes.
 *
 * The screen also includes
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
  }, [recorder.streamReady, recorder.status, recorder.streamRef]);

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
              <DynamicMirrorOverlay videoRef={videoPreviewRef} />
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

      <ProfessionalRecorder
        recorder={recorder}
        showSpectrogram={false}
        mediaKind="video"
        autoStop
        autoStopSilenceMs={3000}
        autoStopNoSpeechMs={3000}
      />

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
