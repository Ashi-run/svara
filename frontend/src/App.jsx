import { useEffect, useState } from "react";
import { getSentences, uploadRecording } from "./lib/api";
import { useRecorder } from "./lib/useRecorder";
import SentenceCard from "./components/SentenceCard";
import ProgressBar from "./components/ProgressBar";
import Recorder from "./components/Recorder";

export default function App() {
  const [sentences, setSentences] = useState([]);
  const [source, setSource] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploadState, setUploadState] = useState("idle"); // idle | uploading | success | error

  const recorder = useRecorder();

  useEffect(() => {
    getSentences().then(({ data, source }) => {
      setSentences(data);
      setSource(source);
      setLoading(false);
    });
  }, []);

  const current = sentences[currentIndex];
  const completedCount = sentences.filter((s) => s.completed).length;

  const handleSave = async () => {
    if (!recorder.blobRef.current || !current) return;
    const nextTake = (current.takeCount || 0) + 1;
    setUploadState("uploading");
    try {
      await uploadRecording({
        sentenceId: current.id,
        takeNumber: nextTake,
        blob: recorder.blobRef.current,
      });
      setSentences((prev) =>
        prev.map((s) =>
          s.id === current.id ? { ...s, completed: true, takeCount: nextTake } : s
        )
      );
      setUploadState("success");
    } catch (err) {
      setUploadState("error");
    }
  };

  const handleRetake = () => {
    recorder.reset();
    setUploadState("idle");
  };

  const handleNext = () => {
    recorder.reset();
    setUploadState("idle");
    setCurrentIndex((i) => Math.min(i + 1, sentences.length - 1));
  };

  if (loading) return <div className="app-shell">Loading sentences…</div>;

  return (
    <div className="app-shell">
      <header>
        <h1>Recording Session</h1>
        {source === "mock" && (
          <p className="mock-notice">
            Using local sentence list — backend not reachable yet.
          </p>
        )}
      </header>

      <ProgressBar completed={completedCount} total={sentences.length} />
      <SentenceCard sentence={current} />

      <Recorder
        status={recorder.status}
        elapsed={recorder.elapsed}
        audioURL={recorder.audioURL}
        micError={recorder.micError}
        onStart={recorder.start}
        onStop={recorder.stop}
        onReset={recorder.reset}
      />

      {recorder.status === "recorded" && uploadState !== "success" && (
        <button onClick={handleSave} disabled={uploadState === "uploading"}>
          {uploadState === "uploading" ? "Saving…" : "Save recording"}
        </button>
      )}

      {uploadState === "success" && (
        <div className="save-success">
          <p className="upload-success">
            Saved ✓ (Take {current.takeCount}
            {current.takeCount > 1 ? ", previous takes kept" : ""})
          </p>
          <button className="retake-btn" onClick={handleRetake}>
            Record another take
          </button>
        </div>
      )}
      {uploadState === "error" && (
        <div className="upload-error-box">
          <p className="upload-error">Couldn't save your recording. Check your connection.</p>
          <button className="retry-btn" onClick={handleSave}>
            Retry
          </button>
        </div>
      )}

      <button onClick={handleNext} disabled={currentIndex >= sentences.length - 1}>
        Next
      </button>
    </div>
  );
}
