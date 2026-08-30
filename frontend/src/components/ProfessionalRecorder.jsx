import { useEffect, useRef } from "react";
import { Mic, Pause, Play, Square, RotateCcw, AlertCircle } from "lucide-react";
import { useRealtimeAudioAnalysis } from "../hooks/useRealtimeAudioAnalysis";

/**
 * Production-quality recording UI. Wraps the existing `useRecorder` hook
 * (unchanged for every other consumer - only pause/resume were added to it)
 * plus `useRealtimeAudioAnalysis` for the live waveform and spectrogram.
 * Both canvases draw real AnalyserNode data every animation frame - not a
 * simulated/looping animation. Canvas internal resolution is kept in sync
 * with its actual rendered CSS width via ResizeObserver, so it stays crisp
 * full-width on mobile instead of a fixed-resolution image stretched by CSS.
 */
export default function ProfessionalRecorder({ recorder, mediaStreamRef }) {
  const { status, elapsed, audioURL, micError, start, stop, pause, resume } = recorder;
  const { waveformData, frequencyData, startAnalysis, stopAnalysis } =
    useRealtimeAudioAnalysis();

  const waveCanvasRef = useRef(null);
  const specCanvasRef = useRef(null);
  const rafRef = useRef(null);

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
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
      }
    });
    canvases.forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  }, []);

  const handleStart = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mediaStreamRef) mediaStreamRef.current = stream;
      startAnalysis(stream);
    } catch {
      // useRecorder.start() below will surface its own micError if this fails too
    }
    start();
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

      if (waveCanvas && status === "recording") {
        const ctx = waveCanvas.getContext("2d");
        const { width, height } = waveCanvas;
        ctx.clearRect(0, 0, width, height);
        ctx.lineWidth = 2 * (window.devicePixelRatio || 1);
        ctx.strokeStyle = "#3E6B64";
        ctx.beginPath();
        const sliceWidth = width / waveformData.length;
        let x = 0;
        for (let i = 0; i < waveformData.length; i++) {
          const v = waveformData[i] / 128.0;
          const y = (v * height) / 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.stroke();
      }

      if (specCanvas && status === "recording") {
        const ctx = specCanvas.getContext("2d");
        const { width, height } = specCanvas;
        ctx.clearRect(0, 0, width, height);
        const barCount = 64;
        const binsPerBar = Math.floor(frequencyData.length / barCount);
        const barWidth = width / barCount;
        for (let i = 0; i < barCount; i++) {
          let sum = 0;
          for (let j = 0; j < binsPerBar; j++) {
            sum += frequencyData[i * binsPerBar + j];
          }
          const avg = sum / binsPerBar;
          const barHeight = (avg / 255) * height;
          const hue = 165 - (avg / 255) * 40;
          ctx.fillStyle = `hsl(${hue}, 35%, ${35 + (avg / 255) * 25}%)`;
          ctx.fillRect(i * barWidth, height - barHeight, barWidth - 1, barHeight);
        }
      }

      rafRef.current = requestAnimationFrame(drawFrame);
    };

    rafRef.current = requestAnimationFrame(drawFrame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [waveformData, frequencyData, status]);

  return (
    <div className="professional-recorder">
      {micError && (
        <div className="mic-error">
          <AlertCircle className="w-4 h-4 inline mr-1.5" />
          {micError}
        </div>
      )}

      <div className="recorder-canvases">
        <div className="canvas-block">
          <span className="canvas-label">Waveform</span>
          <canvas ref={waveCanvasRef} className="recorder-canvas" />
        </div>
        <div className="canvas-block">
          <span className="canvas-label">Spectrogram (live FFT)</span>
          <canvas ref={specCanvasRef} className="recorder-canvas" />
        </div>
      </div>

      <div className="recorder-status-row">
        <span className={`mic-status-dot mic-status-${status}`} />
        <span className="mic-status-text">
          {status === "idle" && "Ready"}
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

      <div className="recorder-controls">
        {status === "idle" && (
          <button className="recorder-btn recorder-btn-glow-mic" onClick={handleStart}>
            <Mic className="w-5 h-5" />
          </button>
        )}
        {status === "recording" && (
          <>
            <button className="recorder-btn" onClick={handlePause}>
              <Pause className="w-4 h-4" /> Pause
            </button>
            <button className="recorder-btn recorder-btn-stop" onClick={handleStop}>
              <Square className="w-4 h-4" /> Stop
            </button>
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
