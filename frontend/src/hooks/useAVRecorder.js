import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Audio+video counterpart to useRecorder(), built specifically for Speech
 * Mirror's spec: "Open screen -> Camera preview appears" (before any
 * recording starts), then the SAME stream is recorded when the user taps
 * the mic - no second permission prompt, no separate camera-only stream
 * plus a separate mic-only stream (the old duplicate-stream bug).
 *
 * Key difference from useRecorder(): the camera+mic stream is acquired
 * ONCE on mount and kept alive across multiple takes (stop() only stops
 * the MediaRecorder, not the tracks), so the live preview never drops out
 * between recordings. Tracks are only released on unmount or if the user
 * explicitly turns the camera off.
 */
export function useAVRecorder() {
  const [status, setStatus] = useState("idle"); // idle | listening | recording | recorded
  const [elapsed, setElapsed] = useState(0);
  const [videoURL, setVideoURL] = useState(null);
  const [micError, setMicError] = useState(null);
  const [streamReady, setStreamReady] = useState(false);

  const streamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const blobRef = useRef(null);
  const timerRef = useRef(null);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreamReady(false);
  }, []);

  // Acquire camera + mic once, immediately - this is what makes the live
  // self-view appear the moment the screen opens, before recording starts.
  const openCamera = useCallback(async () => {
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: true,
      });
      streamRef.current = stream;
      setStreamReady(true);
    } catch (_err) {
      setMicError("Couldn't access the camera/microphone. Check permissions and try again.");
      setStreamReady(false);
    }
  }, []);

  useEffect(() => {
    openCamera();
    return () => stopTracks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickMimeType = () => {
    const candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    return candidates.find((c) => window.MediaRecorder?.isTypeSupported?.(c)) || "";
  };

  const start = useCallback(() => {
    if (!streamRef.current) {
      setMicError("Camera isn't ready yet - try again in a moment.");
      return;
    }
    const mimeType = pickMimeType();
    const recorder = mimeType
      ? new MediaRecorder(streamRef.current, { mimeType })
      : new MediaRecorder(streamRef.current);
    mediaRecorderRef.current = recorder;
    chunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType || "video/webm" });
      blobRef.current = blob;
      setVideoURL(URL.createObjectURL(blob));
      setStatus("recorded");
      // Deliberately NOT calling stopTracks() here - the live preview stream
      // stays open so the user can immediately retake without a second
      // permission prompt or a camera-off flash.
    };

    recorder.start();
    setStatus("recording");
    setElapsed(0);
    timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
  }, []);

  const stop = useCallback(({ releaseAudio = false } = {}) => {
    clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (releaseAudio && streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => track.stop());
    }
  }, []);

  const reset = useCallback(() => {
    if (videoURL) URL.revokeObjectURL(videoURL);
    setVideoURL(null);
    blobRef.current = null;
    setStatus("idle");
    setElapsed(0);
    stopTracks();
    openCamera();
  }, [openCamera, stopTracks, videoURL]);

  return {
    status,
    elapsed,
    audioURL: videoURL, // named audioURL for drop-in compatibility with ProfessionalRecorder
    micError,
    streamRef,
    blobRef,
    streamReady,
    start,
    stop,
    reset,
    stopTracks,
  };
}
