export function createVolumeAnalyser(stream) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = new AudioCtx();
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const timeData = new Uint8Array(analyser.fftSize);

  function readVolume() {
    analyser.getByteTimeDomainData(timeData);
    let sumSquares = 0;
    for (let i = 0; i < timeData.length; i++) {
      const normalized = (timeData[i] - 128) / 128;
      sumSquares += normalized * normalized;
    }
    return Math.sqrt(sumSquares / timeData.length); // 0..1 RMS
  }

  function close() {
    source.disconnect();
    analyser.disconnect();
    audioCtx.close();
  }

  return { readVolume, close };
}
