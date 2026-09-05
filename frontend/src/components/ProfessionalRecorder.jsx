import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Square, RotateCcw, AlertCircle, Loader2 } from "lucide-react";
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
export default function ProfessionalRecorder({ recorder, mediaStreamRef }) {
  const { status, elapsed, audioURL, micError, start, stop, pause, resume } = recorder;
  const { volume, startAnalysis, stopAnalysis, analyserRef } = useRealtimeAudioAnalysis();

  const waveCanvasRef = useRef(null);
  const specCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const waveHistoryRef = useRef([]);
  const specInitializedRef = useRef(false);
  const silenceStartRef = useRef(null);
  const [showSilenceHint, setShowSilenceHint] = useState(false);

  // Mirror `status` into a ref so the stable draw loop can read the latest
  // value without needing `status` in its effect's dependency array.
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Once the recorder actually has a live stream (status flips to
  // "recording"), attach analysis to THAT SAME stream - no separate
  // getUserMedia call.
  useEffect(() => {
    if (status === "recording" && recorder.streamRef?.current) {
      waveHistoryRef.current = [];
      specInitializedRef.current = false;
      silenceStartRef.current = null;
      setShowSilenceHint(false);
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

  const handleStart = () => start();

  const handleStop = () => {
    stop();
    stopAnalysis();
    if (mediaStreamRef?.current) {
      mediaStreamRef.current = null;
    }
  };

  const handlePause = () => pause();
  const handleResume = () => resume();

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
          else if (performance.now() - silenceStartRef.current > 2500) setShowSilenceHint(true);
        } else {
          silenceStartRef.current = null;
          setShowSilenceHint(false);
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
        <canvas ref={specCanvasRef} className="recorder-canvas" />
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
          {status === "recording" && "Recording"}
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

      <div className="recorder-controls">
        {status === "idle" && (
          <div className="voice-bloom-wrap">
            <VoiceBloom volume={0} active={false} />
            <button className="recorder-btn recorder-btn-glow-mic" onClick={handleStart}>
              <Mic className="w-5 h-5" />
            </button>
          </div>
        )}
        {status === "listening" && (
          <div className="voice-bloom-wrap">
            <VoiceBloom volume={0} active={false} />
            <span className="recorder-btn recorder-btn-glow-mic recorder-btn-glow-mic-active">
              <Loader2 className="w-5 h-5 animate-spin" />
            </span>
          </div>
        )}
        {status === "recording" && (
          <>
            <div className="voice-bloom-wrap">
              <VoiceBloom volume={volume} active />
              <span className="recorder-btn recorder-btn-glow-mic recorder-btn-glow-mic-active">
                <Mic className="w-5 h-5" />
              </span>
            </div>
            <div className="recorder-controls-row">
              <button className="recorder-btn" onClick={handlePause}>
                <Pause className="w-4 h-4" /> Pause
              </button>
              <button className="recorder-btn recorder-btn-stop" onClick={handleStop}>
                <Square className="w-4 h-4" /> Stop
              </button>
            </div>
          </>
        )}
        {status === "paused" && (
          <>
            <button className="recorder-btn recorder-btn-primary" onClick={handleResume}>
              <Play className="w-4 h-4" /> Resume
            </button>
            <button className="recorder-btn recorder-btn-stop" onClick={handleStop}>
              <Square className="w-4 h-4" /> Stop
            </button>
          </>
        )}
        {status === "recorded" && audioURL && (
          <>
            <audio src={audioURL} controls className="recorder-replay" />
            <button className="recorder-btn" onClick={recorder.reset}>
              <RotateCcw className="w-4 h-4" /> Re-record
            </button>
          </>
        )}
      </div>
    </div>
  );
}
