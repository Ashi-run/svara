import { useEffect, useRef, useState } from "react";

/**
 * Renders static peak bars (from getWaveformPeaks) plus a vertical playhead
 * line that moves in real time with the given <audio> element's playback
 * position - driven by the real `timeupdate` event, not simulated.
 */
export default function PlaybackWaveform({ peaks, audioRef, color = "#3E6B64" }) {
  const canvasRef = useRef(null);
  const [progress, setProgress] = useState(0); // 0-1

  useEffect(() => {
    const audio = audioRef?.current;
    if (!audio) return;
    const onTimeUpdate = () => {
      if (audio.duration > 0) setProgress(audio.currentTime / audio.duration);
    };
    const onEnded = () => setProgress(0);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
    };
  }, [audioRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks) return;
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);

    const mid = height / 2;
    const barWidth = width / peaks.length;
    const playheadX = progress * width;

    peaks.forEach((p, i) => {
      const x = i * barWidth;
      const barHeight = Math.max(2, p * (height - 8));
      ctx.fillStyle = x < playheadX ? color : "rgba(154, 150, 141, 0.4)";
      ctx.fillRect(x, mid - barHeight / 2, Math.max(1, barWidth - 1), barHeight);
    });

    // Playhead line
    ctx.strokeStyle = "#C1604A";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, height);
    ctx.stroke();
  }, [peaks, progress, color]);

  return <canvas ref={canvasRef} width={280} height={70} className="playback-waveform-canvas" />;
}
