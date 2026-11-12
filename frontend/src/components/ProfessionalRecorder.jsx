import { useEffect, useRef, useState } from "react";
import { Mic, Square, RotateCcw, AlertCircle, Loader2 } from "lucide-react";
import { useRealtimeAudioAnalysis } from "../hooks/useRealtimeAudioAnalysis";
import VoiceBloom from "./VoiceBloom";

const HISTORY_LENGTH = 150; // ~5s of history at 30fps - scrolling waveform strip width

/**
 * Shares the SAME MediaStream that useRecorder() already acquires
 * internally for MediaRecorder (via recorder.streamRef) - does NOT request
 * a second, redundant getUserMedia stream. Two concurrent streams from the
 * same device was a real source of fragility (double permission prompts,
 * potential device-busy conflicts on some browsers/OSes).
 *
 * The canvas draw loop is ONE stable requestAnimationFrame chain (started
 * once, empty effect deps) reading directly from the analyser's ref each
 * frame - not a React effect keyed on state that changes every frame
 * (which was cancelling and rescheduling the animation on nearly every
 * render instead of running as a single continuous loop).
 */
export default function ProfessionalRecorder({
  recorder,
  mediaStreamRef,
  showSpectrogram = false,
  mediaKind = "audio",
  // Automatic recording mode (redesign: "Recording behavior" section).
  // Recording screens start listening automatically and stop after silence;
  // callers can opt back into manual control with autoStart/autoStop.
  autoStop = true,
  autoStopSilenceMs = 5000,
  autoStopNoSpeechMs = 5000,
  autoStopMinSpeechMs = 250,
  autoStopMaxMs = 8000,
  autoStart = true,
}) {
  const { status, elapsed, audioURL, micError, start, stop } = recorder;
  const { volume, startAnalysis, stopAnalysis, analyserRef } = useRealtimeAudioAnalysis();

  const waveCanvasRef = useRef(null);
  const specCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const waveHistoryRef = useRef([]);
  const specInitializedRef = useRef(false);
  const silenceStartRef = useRef(null);
  const [showSilenceHint, setShowSilenceHint] = useState(false);
  // Auto-stop bookkeeping - separate from the "you're too quiet" hint
  // above, which is about detecting NO speech at all. This tracks speech
  // that WAS detected, then stopped, to auto-stop instead of waiting on a
  // manual tap. Refs (not state) because the draw loop needs the latest
  // value every frame without re-subscribing.
  const hasSpokenRef = useRef(false);
  const speechSinceRef = useRef(null);
  const autoSilenceStartRef = useRef(null);
  const autoStoppedRef = useRef(false);
  const recordingStartedAtRef = useRef(null);
  const autoStopMaxMsRef = useRef(autoStopMaxMs);
  const autoStopNoSpeechMsRef = useRef(autoStopNoSpeechMs);
  const autoStartAttemptedRef = useRef(false);
  useEffect(() => {
    autoStopMaxMsRef.current = autoStopMaxMs;
  }, [autoStopMaxMs]);
  useEffect(() => {
    autoStopNoSpeechMsRef.current = autoStopNoSpeechMs;
  }, [autoStopNoSpeechMs]);

  // Mirror `status` into a ref so the stable draw loop can read the latest
  // value without needing `status` in its effect's dependency array.
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Mirror autoStop settings + the latest handleStop into refs so the
  // stable draw loop (effect deps: [analyserRef], runs once) always reads
  // current values instead of closing over the first render's.
  const autoStopRef = useRef(autoStop);
  const autoStopSilenceMsRef = useRef(autoStopSilenceMs);
  const autoStopMinSpeechMsRef = useRef(autoStopMinSpeechMs);
  const handleStopRef = useRef(() => {});
  useEffect(() => {
    autoStopRef.current = autoStop;
    autoStopSilenceMsRef.current = autoStopSilenceMs;
    autoStopMinSpeechMsRef.current = autoStopMinSpeechMs;
  }, [autoStop, autoStopSilenceMs, autoStopMinSpeechMs]);

  useEffect(() => {
    if (status === "recorded") autoStartAttemptedRef.current = false;
  }, [status]);

  useEffect(() => {
    const streamReady = recorder.streamReady === undefined || recorder.streamReady;
    if (!autoStart || status !== "idle" || !streamReady || autoStartAttemptedRef.current) return undefined;
    autoStartAttemptedRef.current = true;
    const timer = setTimeout(() => start(), 250);
    return () => clearTimeout(timer);
  }, [autoStart, recorder.streamReady, start, status]);

  // Once the recorder actually has a live stream (status flips to
  // "recording"), attach analysis to THAT SAME stream - no separate
  // getUserMedia call.
  useEffect(() => {
    if (status === "recording" && recorder.streamRef?.current) {
      waveHistoryRef.current = [];
      specInitializedRef.current = false;
      silenceStartRef.current = null;
      setShowSilenceHint(false);
      hasSpokenRef.current = false;
      speechSinceRef.current = null;
      autoSilenceStartRef.current = null;
      autoStoppedRef.current = false;
      recordingStartedAtRef.current = performance.now();
      startAnalysis(recorder.streamRef.current);
      if (mediaStreamRef) mediaStreamRef.current = recorder.streamRef.current;
    }
    if (status === "recorded" || status === "idle") {
      stopAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Keep canvas drawing-buffer resolution matched to actual CSS size.
  useEffect(() => {
    const canvases = [waveCanvasRef.current, specCanvasRef.current].filter(Boolean);
    if (canvases.length === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const canvas = entry.target;
        const width = Math.round(entry.contentRect.width * dpr);
        const height = Math.round(entry.contentRect.height * dpr);
        if (canvas.width !== width) {
          canvas.width = width;
          specInitializedRef.current = false;
        }
        if (canvas.height !== height) {
          canvas.height = height;
          specInitializedRef.current = false;
        }
      }
    });
    canvases.forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  }, []);

  const handleStop = () => {
    stop({ releaseAudio: autoStopRef.current });
    stopAnalysis();
    if (mediaStreamRef?.current) {
      mediaStreamRef.current = null;
    }
  };
  useEffect(() => {
    handleStopRef.current = handleStop;
  });

  // Single toggle - tap to start, tap again to stop. No separate
  // pause/resume buttons in the UI (Voice Memos-style), per the recorder
  // spec: one mic button, two states, nothing else to think about.
  const handleToggle = () => {
    // In autoStop mode there is deliberately no manual stop tap - the mic
    // stops itself on a detected pause (or the max-duration safety net
    // above). Tapping again while recording does nothing, rather than
    // exposing a de-facto stop button the redesign asks to remove.
    if (status === "recording") {
      if (!autoStop) handleStop();
      return;
    }
    if (status === "idle") start();
  };

  // ONE stable draw loop, started once, reading live data straight from the
  // analyser (via ref) every frame - not gated by React re-renders.
  useEffect(() => {
    const timeArr = new Uint8Array(2048);
    const freqArr = new Uint8Array(1024);

    const drawFrame = () => {
      const analyser = analyserRef.current;
      const isRecording = statusRef.current === "recording";
      const waveCanvas = waveCanvasRef.current;
      const specCanvas = specCanvasRef.current;

      if (analyser && isRecording) {
        analyser.getByteTimeDomainData(timeArr);
        analyser.getByteFrequencyData(freqArr);

        let peak = 0;
        for (let i = 0; i < timeArr.length; i++) {
          const v = Math.abs(timeArr[i] / 128.0 - 1);
          if (v > peak) peak = v;
        }
        waveHistoryRef.current.push(peak);
        if (waveHistoryRef.current.length > HISTORY_LENGTH) {
          waveHistoryRef.current.shift();
        }

        let sumSquares = 0;
        for (let i = 0; i < timeArr.length; i++) {
          const v = (timeArr[i] - 128) / 128;
          sumSquares += v * v;
        }
        const rms = Math.sqrt(sumSquares / timeArr.length);
        const currentVolume = Math.min(1, rms * 3.2);

        const SILENCE_THRESHOLD = 0.04;
        if (currentVolume < SILENCE_THRESHOLD) {
          if (silenceStartRef.current === null) silenceStartRef.current = performance.now();
          else if (performance.now() - silenceStartRef.current > 2500 && !autoStopRef.current) {
            setShowSilenceHint(true);
          }
        } else {
          silenceStartRef.current = null;
          setShowSilenceHint(false);
        }

        // --- Auto-stop: "tap once, it detects silence, it stops itself" ---
        // A separate, higher threshold marks genuine speech (not just
        // room noise), tracked cumulatively via speechSinceRef so a brief
        // dip mid-word doesn't reset progress toward the minimum. Only
        // once real speech has been heard for autoStopMinSpeechMs do we
        // start counting trailing silence toward the auto-stop - this
        // stops the mic auto-cutting itself before the patient has said
        // anything (e.g. during the initial "listening" beat).
        const SPEECH_THRESHOLD = 0.08;
        if (autoStopRef.current) {
          const now = performance.now();
          // Hard safety net: if silence detection never fires (noisy
          // room, quiet speaker), force-stop after autoStopMaxMs rather
          // than recording forever with no stop button visible.
          if (
            recordingStartedAtRef.current !== null &&
            now - recordingStartedAtRef.current > autoStopMaxMsRef.current &&
            !autoStoppedRef.current
          ) {
            autoStoppedRef.current = true;
            handleStopRef.current();
          } else if (currentVolume > SPEECH_THRESHOLD) {
            if (speechSinceRef.current === null) speechSinceRef.current = now;
            if (!hasSpokenRef.current && now - speechSinceRef.current > autoStopMinSpeechMsRef.current) {
              hasSpokenRef.current = true;
            }
            autoSilenceStartRef.current = null;
          } else {
            speechSinceRef.current = null;
            if (hasSpokenRef.current) {
              if (autoSilenceStartRef.current === null) autoSilenceStartRef.current = now;
              else if (
                now - autoSilenceStartRef.current > autoStopSilenceMsRef.current &&
                !autoStoppedRef.current
              ) {
                autoStoppedRef.current = true;
                handleStopRef.current();
              }
            } else if (
              recordingStartedAtRef.current !== null &&
              now - recordingStartedAtRef.current > autoStopNoSpeechMsRef.current &&
              !autoStoppedRef.current
            ) {
              autoStoppedRef.current = true;
              handleStopRef.current();
            }
          }
        }
      }

      // --- Scrolling waveform (Voice Memos-style) ---
      if (waveCanvas) {
        const ctx = waveCanvas.getContext("2d");
        const { width, height } = waveCanvas;
        const mid = height / 2;
        ctx.clearRect(0, 0, width, height);
        const history = waveHistoryRef.current;
        if (history.length > 1) {
          const barWidth = width / HISTORY_LENGTH;
          ctx.fillStyle = "#3E6B64";
          history.forEach((amp, i) => {
            const x = width - (history.length - i) * barWidth;
            const barHeight = Math.max(2, amp * height * 0.9);
            ctx.fillRect(x, mid - barHeight / 2, Math.max(1, barWidth - 1), barHeight);
          });
        } else {
          ctx.strokeStyle = "#E3DFD6";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, mid);
          ctx.lineTo(width, mid);
          ctx.stroke();
        }
      }

      // --- Scrolling waterfall spectrogram (hardware-accelerated self-blit) ---
      if (specCanvas) {
        const ctx = specCanvas.getContext("2d");
        const { width, height } = specCanvas;

        if (!specInitializedRef.current) {
          ctx.fillStyle = "#F7F5F1";
          ctx.fillRect(0, 0, width, height);
          specInitializedRef.current = true;
        }

        if (analyser && isRecording) {
          ctx.drawImage(specCanvas, 1, 0, width - 1, height, 0, 0, width - 1, height);
          const bins = freqArr.length;
          for (let y = 0; y < height; y++) {
            const binIndex = Math.floor(((height - y) / height) * bins);
            const intensity = freqArr[Math.min(bins - 1, binIndex)] / 255;
            const hue = 165 - intensity * 45;
            const light = 92 - intensity * 55;
            ctx.fillStyle = `hsl(${hue}, 40%, ${light}%)`;
            ctx.fillRect(width - 1, y, 1, 1);
          }
        }
      }

      rafRef.current = requestAnimationFrame(drawFrame);
    };

    rafRef.current = requestAnimationFrame(drawFrame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [analyserRef]);

  return (
    <div className="professional-recorder">
      {micError && (
        <div className="mic-error">
          <AlertCircle className="w-4 h-4 inline mr-1.5" />
          {micError}
        </div>
      )}

      <div className="recorder-canvases">
        <canvas ref={waveCanvasRef} className="recorder-canvas" />
        {showSpectrogram && <canvas ref={specCanvasRef} className="recorder-canvas" />}
      </div>

      <div className="recorder-status-row">
        <span className={`mic-status-dot mic-status-${status}`} />
        <span className="mic-status-text">
          {status === "idle" && "Ready"}
          {status === "listening" && (
            <>
              <Loader2 className="w-3 h-3 inline animate-spin mr-1" />
              Listening…
            </>
          )}
          {status === "recording" && (autoStop ? "Recording — go ahead" : "Recording")}
          {status === "paused" && "Paused"}
          {status === "recorded" && "Recorded"}
        </span>
        {(status === "recording" || status === "paused") && (
          <span className="recorder-timer tabular-nums">
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
          </span>
        )}
      </div>
      {showSilenceHint && status === "recording" && (
        <p className="silence-hint">Not picking up much sound — try speaking a little louder.</p>
      )}
      {autoStop && status === "recording" && (
        <p className="auto-record-hint">It'll stop automatically once you pause.</p>
      )}
      {autoStart && status === "idle" && (
        <p className="auto-record-hint">Microphone starts automatically when this screen opens.</p>
      )}

      <div className="recorder-controls">
        {(status === "idle" || status === "listening" || status === "recording") && (
          <div className="voice-bloom-wrap">
            <VoiceBloom volume={status === "recording" ? volume : 0} active={status === "recording"} />
            {!autoStart && <button
              className={`recorder-btn recorder-btn-glow-mic${
                status !== "idle" ? " recorder-btn-glow-mic-active" : ""
              }${status === "recording" ? " recorder-btn-glow-mic-recording" : ""}`}
              onClick={handleToggle}
              disabled={status === "listening" || (autoStop && status === "recording")}
              aria-label={
                status === "recording" ? (autoStop ? "Recording" : "Stop recording") : "Start recording"
              }
            >
              {status === "listening" ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : status === "recording" ? (
                autoStop ? <Mic className="w-5 h-5" /> : <Square className="w-5 h-5" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>}
          </div>
        )}
        {status === "recorded" && audioURL && (
          <>
            {mediaKind === "video" ? (
              <video src={audioURL} controls playsInline className="recorder-replay-video" />
            ) : (
              <audio src={audioURL} controls className="recorder-replay" />
            )}
            <button className="recorder-btn" onClick={recorder.reset}>
              <RotateCcw className="w-4 h-4" /> Retake
            </button>
          </>
        )}
      </div>
    </div>
  );
}
