import { useEffect, useRef } from "react";

export default function WaveformOverlay({ referencePeaks, attemptPeaks }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const mid = height / 2;

    const drawSeries = (peaks, color) => {
      if (!peaks || peaks.length === 0) return;
      const barWidth = width / peaks.length;
      ctx.fillStyle = color;
      peaks.forEach((p, i) => {
        const barHeight = Math.max(1, p * (height - 8));
        ctx.fillRect(i * barWidth, mid - barHeight / 2, Math.max(1, barWidth - 1), barHeight);
      });
    };

    // reference drawn first (behind), attempt drawn on top with transparency
    drawSeries(referencePeaks, "rgba(154, 150, 141, 0.55)");
    drawSeries(attemptPeaks, "rgba(62, 107, 100, 0.75)");
  }, [referencePeaks, attemptPeaks]);

  return <canvas ref={canvasRef} width={320} height={110} className="waveform-canvas" />;
}
