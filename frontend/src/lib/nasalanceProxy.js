/* ============================================================================
   nasalanceProxy.js
   ----------------------------------------------------------------------------
   IMPORTANT: This is NOT a clinical nasometer. Real nasalance measurement
   requires simultaneous nasal + oral microphone channels (a dedicated
   nasometer device) or accelerometer hardware — a single mic cannot reliably
   separate nasal from oral acoustic energy.

   This module computes a rough spectral-tilt heuristic (energy concentrated
   in the ~250–450 Hz band, where nasal formant/anti-formant shifts often
   show up, relative to total energy) as a loose, indicative proxy only.
   It is presented to the user as an estimate, never as a measurement or
   diagnosis, and should be replaced with real nasometry hardware/data for
   any clinical use.
   ============================================================================ */

export function createNasalityAnalyser(stream) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = new AudioCtx();
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const freqData = new Uint8Array(analyser.frequencyBinCount);
  const binHz = audioCtx.sampleRate / analyser.fftSize;
  const bandStart = Math.floor(250 / binHz);
  const bandEnd = Math.ceil(450 / binHz);

  function readEstimate() {
    analyser.getByteFrequencyData(freqData);
    let bandEnergy = 0;
    let totalEnergy = 0;
    for (let i = 0; i < freqData.length; i++) {
      totalEnergy += freqData[i];
      if (i >= bandStart && i <= bandEnd) bandEnergy += freqData[i];
    }
    if (totalEnergy < 5) return 0; // essentially silence
    const ratio = bandEnergy / totalEnergy;
    // scale roughly to 0-100 for display; boundaries are heuristic, not calibrated
    return Math.min(100, Math.round(ratio * 260));
  }

  function close() {
    source.disconnect();
    analyser.disconnect();
    audioCtx.close();
  }

  return { readEstimate, close };
}
