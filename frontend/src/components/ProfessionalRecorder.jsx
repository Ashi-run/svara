import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Square, RotateCcw, AlertCircle, Loader2 } from "lucide-react";
import { useRealtimeAudioAnalysis } from "../hooks/useRealtimeAudioAnalysis";
import VoiceBloom from "./VoiceBloom";

const HISTORY_LENGTH = 150; // ~5s of history at 30fps - scrolling waveform strip width

export default function ProfessionalRecorder({ recorder, mediaStreamRef }) {
  const { status, elapsed, audioURL, micError, start, stop, pause, resume } = recorder;
  const { waveformData, frequencyData, volume, startAnalysis, stopAnalysis } =
    useRealtimeAudioAnalysis();

  const waveCanvasRef = useRef(null);
  const specCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const waveHistoryRef = useRef([]); // rolling buffer of peak amplitudes, for the scrolling waveform
  const specInitializedRef = useRef(false);
  const silenceStartRef = useRef(null);
  const [showSilenceHint, setShowSilenceHint] = useState(false);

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
          specInitializedRef.current = false; // resized -> clear scrolling spectrogram state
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

  const handleStart = async () => {
    console.log("[debug] Mic clicked"); // TEMP - remove once confirmed fixed
    waveHistoryRef.current = [];
    specInitializedRef.current = false;
    silenceStartRef.current = null;
    setShowSilenceHint(false);
    // recorder.start() (below) already flips status to "listening" immediately,
    // before its own getUserMedia call resolves - see hooks/useRecorder.js.
    const startPromise = start();
    try {
      console.log("[debug] Requesting microphone (analysis stream)"); // TEMP
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log("[debug] Microphone granted (analysis stream)"); // TEMP
      if (mediaStreamRef) mediaStreamRef.current = stream;
      startAnalysis(stream);
    } catch (err) {
      console.error("[debug] Analysis stream getUserMedia failed:", err); // TEMP
      // useRecorder's own start() surfaces its own micError if this fails too
    }
    await startPromise;
  };

  const handleStop = () => {
    stop();
    stopAnalysis();
    if (mediaStreamRef?.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const handlePause = () => pause();
  const handleResume = () => resume();

  useEffect(() => {
    const drawFrame = () => {
      const waveCanvas = waveCanvasRef.current;
      const specCanvas = specCanvasRef.current;

      if (status === "recording") {
        const SILENCE_THRESHOLD = 0.04;
        if (volume < SILENCE_THRESHOLD) {
          if (silenceStartRef.current === null) silenceStartRef.current = performance.now();
          else if (performance.now() - silenceStartRef.current > 2500) setShowSilenceHint(true);
        } else {
          silenceStartRef.current = null;
          setShowSilenceHint(false);
        }
      }

      // Compute this frame's peak amplitude (0-1) from the real time-domain data.
      if (status === "recording") {
        let peak = 0;
        for (let i = 0; i < waveformData.length; i++) {
          const v = Math.abs(waveformData[i] / 128.0 - 1);
          if (v > peak) peak = v;
        }
        waveHistoryRef.current.push(peak);
        if (waveHistoryRef.current.length > HISTORY_LENGTH) {
          waveHistoryRef.current.shift();
        }
      }

      // --- Scrolling waveform (Voice Memos-style): draws the real
      // accumulated peak history as a left-to-right strip chart, most
      // recent sample on the right. Real Web Audio API amplitude data,
      // not a canned animation. ---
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

      // --- Scrolling waterfall spectrogram: shifts the EXISTING CANVAS
      // CONTENT one pixel left via a hardware-accelerated self-blit
      // (ctx.drawImage), then draws the current real FFT column at the
      // right edge. This replaces a getImageData/putImageData round-trip
      // that ran every animation frame - a well-known, expensive CPU<->GPU
      // pixel-array copy that was almost certainly the real cause of the
      // "recording UI appears unresponsive" symptom. Same visual result,
      // much cheaper. ---
      if (specCanvas) {
        const ctx = specCanvas.getContext("2d");
        const { width, height } = specCanvas;

        if (!specInitializedRef.current) {
          ctx.fillStyle = "#F7F5F1";
          ctx.fillRect(0, 0, width, height);
          specInitializedRef.current = true;
        }

        if (status === "recording") {
          ctx.drawImage(specCanvas, 1, 0, width - 1, height, 0, 0, width - 1, height);

          const bins = frequencyData.length;
          for (let y = 0; y < height; y++) {
            const binIndex = Math.floor(((height - y) / height) * bins);
            const intensity = frequencyData[Math.min(bins - 1, binIndex)] / 255;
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
  }, [waveformData, frequencyData, status, volume]);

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
