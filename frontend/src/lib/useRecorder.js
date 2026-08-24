import { useCallback, useEffect, useRef, useState } from "react";

/* ============================================================================
   useRecorder
   ----------------------------------------------------------------------------
   Wraps the browser's MediaRecorder API: start/stop, a running timer while
   recording, and the resulting audio Blob for upload. No extra libraries.
   ============================================================================ */
export function useRecorder() {
  const [status, setStatus] = useState("idle"); // idle | recording | recorded
  const [elapsed, setElapsed] = useState(0);
  const [audioURL, setAudioURL] = useState(null);
  const [micError, setMicError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const blobRef = useRef(null);
  const timerRef = useRef(null);

  const cleanupStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => () => cleanupStream(), [cleanupStream]);

  const start = async () => {
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        blobRef.current = blob;
        setAudioURL(URL.createObjectURL(blob));
        setStatus("recorded");
        cleanupStream();
      };

      recorder.start();
      setStatus("recording");
      setElapsed(0);
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } catch (err) {
      setMicError(
        "Couldn't access the microphone. Check your browser's permission settings and try again."
      );
    }
  };

  const stop = () => {
    clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const reset = () => {
    if (audioURL) URL.revokeObjectURL(audioURL);
    setAudioURL(null);
    blobRef.current = null;
    setStatus("idle");
    setElapsed(0);
  };

  return { status, elapsed, audioURL, micError, blobRef, start, stop, reset };
}
