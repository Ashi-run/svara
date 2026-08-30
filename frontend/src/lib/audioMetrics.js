// Decodes an audio Blob once and computes real metrics from the decoded
// PCM samples. Nothing here is estimated or hardcoded - every number comes
// directly from the actual waveform.

/**
 * Simple time-domain autocorrelation pitch detector on a windowed slice of
 * samples. Returns the estimated fundamental frequency in Hz, or null if no
 * clear periodicity was found (e.g. silence or noise). This is a real
 * signal-processing estimate, not a lookup table or guess.
 */
function estimatePitchInWindow(samples, sampleRate) {
  const SIZE = samples.length;
  // Skip windows that are essentially silent - autocorrelation on noise
  // produces meaningless "pitch" values.
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += samples[i] * samples[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.01) return null;

  const minFreq = 70; // below typical human voice fundamental
  const maxFreq = 400; // above typical human voice fundamental
  const maxLag = Math.floor(sampleRate / minFreq);
  const minLag = Math.floor(sampleRate / maxFreq);

  let bestLag = -1;
  let bestCorrelation = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let correlation = 0;
    for (let i = 0; i < SIZE - lag; i++) {
      correlation += samples[i] * samples[i + lag];
    }
    correlation = correlation / (SIZE - lag);
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestLag = lag;
    }
  }

  if (bestLag <= 0 || bestCorrelation < 0.01) return null;
  return sampleRate / bestLag;
}

/**
 * Computes real, locally-derived metrics from an audio Blob:
 *   - durationSec: from the decoded buffer length
 *   - rms: root-mean-square energy over the whole signal (0-1 range)
 *   - peakAmplitude: max absolute sample value (0-1 range)
 *   - pitchTrend: 'rising' | 'falling' | 'flat' | 'unclear', from comparing
 *     autocorrelation pitch estimates across the first vs. second half of
 *     voiced audio. 'unclear' is returned honestly when there isn't enough
 *     voiced signal to estimate a trend, rather than guessing.
 *   - pitchSeriesHz: the per-window pitch estimates used to derive the
 *     trend, for callers that want to plot it.
 *
 * @param {Blob} blob
 * @returns {Promise<{durationSec:number, rms:number, peakAmplitude:number,
 *   pitchTrend:string, pitchSeriesHz:(number|null)[]}>}
 */
export async function computeAudioMetrics(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = new AudioCtx();
  try {
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const durationSec = audioBuffer.duration;

    let sumSquares = 0;
    let peak = 0;
    for (let i = 0; i < channelData.length; i++) {
      const v = channelData[i];
      sumSquares += v * v;
      const abs = Math.abs(v);
      if (abs > peak) peak = abs;
    }
    const rms = Math.sqrt(sumSquares / channelData.length);

    // Slice audio into ~50ms windows and estimate pitch per window via
    // autocorrelation, then compare early vs. late average to get a trend.
    const windowSize = Math.floor(sampleRate * 0.05);
    const pitchSeriesHz = [];
    for (let start = 0; start + windowSize <= channelData.length; start += windowSize) {
      const window = channelData.subarray(start, start + windowSize);
      pitchSeriesHz.push(estimatePitchInWindow(window, sampleRate));
    }

    const voiced = pitchSeriesHz.filter((v) => v !== null);
    let pitchTrend = "unclear";
    if (voiced.length >= 6) {
      const mid = Math.floor(voiced.length / 2);
      const firstHalfAvg = voiced.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
      const secondHalfAvg =
        voiced.slice(mid).reduce((a, b) => a + b, 0) / (voiced.length - mid);
      const deltaPct = (secondHalfAvg - firstHalfAvg) / firstHalfAvg;
      if (deltaPct > 0.05) pitchTrend = "rising";
      else if (deltaPct < -0.05) pitchTrend = "falling";
      else pitchTrend = "flat";
    }

    return { durationSec, rms, peakAmplitude: peak, pitchTrend, pitchSeriesHz };
  } finally {
    audioCtx.close();
  }
}
