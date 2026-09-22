// Decodes an audio Blob and extracts a downsampled array of peak amplitudes,
// suitable for drawing a waveform on a canvas. Works on the MediaRecorder
// output (audio/webm) via the standard Web Audio decodeAudioData API.
export async function getWaveformPeaks(blob, numPoints = 200) {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = new AudioCtx();
  try {
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / numPoints));
    const peaks = new Array(numPoints).fill(0);
    for (let i = 0; i < numPoints; i++) {
      const start = i * blockSize;
      let max = 0;
      for (let j = 0; j < blockSize; j++) {
        const val = Math.abs(channelData[start + j] || 0);
        if (val > max) max = val;
      }
      peaks[i] = max;
    }
    return peaks;
  } finally {
    audioCtx.close();
  }
}
