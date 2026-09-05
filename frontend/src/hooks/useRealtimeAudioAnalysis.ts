import React, { useCallback, useRef, useState } from "react";

/**
 * Real-time audio analysis via the Web Audio API's AnalyserNode.
 *
 * `waveformData` is time-domain data (for a waveform line/bars).
 * `frequencyData` is real FFT magnitude data (for a spectrogram/bar chart) -
 * both come straight from AnalyserNode.getByteTimeDomainData /
 * getByteFrequencyData, sampled every animation frame. Nothing here is
 * simulated or randomly generated.
 *
 * Usage:
 *   const { waveformData, frequencyData, volume, startAnalysis, stopAnalysis } =
 *     useRealtimeAudioAnalysis();
 *
 *   // once you have a MediaStream (e.g. from getUserMedia):
 *   startAnalysis(stream);
 *   // ...
 *   stopAnalysis();
 */

export interface AudioAnalysisState {
  /** Time-domain samples, 0-255, length = fftSize (2048 by default). */
  waveformData: Uint8Array;
  /** Frequency-domain magnitudes, 0-255, length = fftSize / 2. */
  frequencyData: Uint8Array;
  /** RMS volume for this frame, normalized roughly 0-1. */
  volume: number;
  /** Starts analysing the given MediaStream (e.g. from getUserMedia). */
  startAnalysis: (stream: MediaStream) => void;
  /** Stops analysis and releases the AudioContext/AnalyserNode. */
  stopAnalysis: () => void;
  /** True while actively analysing. */
  isAnalyzing: boolean;
  /**
   * Raw AnalyserNode ref - for a consumer that wants to run its own stable
   * requestAnimationFrame loop (e.g. driving a <canvas>) reading data
   * directly every frame, rather than depending on this hook's React state
   * updates (and therefore a full component re-render) for every single
   * frame. `.current` is null until startAnalysis() has been called.
   */
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
}

const FFT_SIZE = 2048;

export function useRealtimeAudioAnalysis(): AudioAnalysisState {
  const [waveformData, setWaveformData] = useState<Uint8Array>(
    () => new Uint8Array(FFT_SIZE)
  );
  const [frequencyData, setFrequencyData] = useState<Uint8Array>(
    () => new Uint8Array(FFT_SIZE / 2)
  );
  const [volume, setVolume] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const tick = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const timeArr = new Uint8Array(analyser.fftSize);
    const freqArr = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(timeArr);
    analyser.getByteFrequencyData(freqArr);

    // RMS volume from the real time-domain samples (128 = silence/center line).
    let sumSquares = 0;
    for (let i = 0; i < timeArr.length; i++) {
      const v = (timeArr[i] - 128) / 128;
      sumSquares += v * v;
    }
    const rms = Math.sqrt(sumSquares / timeArr.length);

    setWaveformData(timeArr);
    setFrequencyData(freqArr);
    setVolume(Math.min(1, rms * 3.2));

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startAnalysis = useCallback(
    (stream: MediaStream) => {
      // Stop any previous session first so we never leak a context.
      if (audioCtxRef.current) {
        stopAnalysisInternal();
      }

      const AudioCtxCtor: typeof AudioContext =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtxCtor();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);

      audioCtxRef.current = audioCtx;
      analyserRef.current = analyser;
      sourceRef.current = source;

      setIsAnalyzing(true);
      rafRef.current = requestAnimationFrame(tick);
    },
    [tick]
  );

  const stopAnalysisInternal = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const stopAnalysis = useCallback(() => {
    stopAnalysisInternal();
    setIsAnalyzing(false);
    setVolume(0);
  }, []);

  return { waveformData, frequencyData, volume, startAnalysis, stopAnalysis, isAnalyzing, analyserRef };
}
