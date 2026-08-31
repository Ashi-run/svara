import { useEffect, useRef } from "react";
import { Mic, Pause, Play, Square, RotateCcw, AlertCircle } from "lucide-react";
import { useRealtimeAudioAnalysis } from "../hooks/useRealtimeAudioAnalysis";

const HISTORY_LENGTH = 150; // ~5s of history at 30fps - scrolling waveform strip width

export default function ProfessionalRecorder({ recorder, mediaStreamRef }) {
  const { status, elapsed, audioURL, micError, start, stop, pause, resume } = recorder;
  const { waveformData, frequencyData, startAnalysis, stopAnalysis } =
    useRealtimeAudioAnalysis();

  const waveCanvasRef = useRef(null);
  const specCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const waveHistoryRef = useRef([]); // rolling buffer of peak amplitudes, for the scrolling waveform
  const specInitializedRef = useRef(false);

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
    waveHistoryRef.current = [];
    specInitializedRef.current = false;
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

      if (status === "recording") {
        // Compute this frame's peak amplitude (0-1) from the real time-domain data.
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

      // --- Scrolling waveform: draws the real accumulated peak history as a
      // left-to-right strip chart, most recent sample on the right. ---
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

      // --- Scrolling waterfall spectrogram: shifts existing pixels left by
      // one column each frame, draws the current real FFT column at the
      // right edge, color-mapped by intensity per frequency bin. ---
      if (specCanvas) {
        const ctx = specCanvas.getContext("2d");
        const { width, height } = specCanvas;

        if (!specInitializedRef.current) {
          ctx.fillStyle = "#F7F5F1";
          ctx.fillRect(0, 0, width, height);
          specInitializedRef.current = true;
        }

        if (status === "recording") {
          const imageData = ctx.getImageData(1, 0, width - 1, height);
          ctx.putImageData(imageData, 0, 0);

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
        <canvas ref={waveCanvasRef} className="recorder-canvas" />
        <canvas ref={specCanvasRef} className="recorder-canvas" />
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
