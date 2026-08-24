import { useEffect, useState } from "react";
import { getSentences } from "./lib/api";
import SentenceCard from "./components/SentenceCard";
import ProgressBar from "./components/ProgressBar";

export default function App() {
  const [sentences, setSentences] = useState([]);
  const [source, setSource] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSentences().then(({ data, source }) => {
      setSentences(data);
      setSource(source);
      setLoading(false);
    });
  }, []);

  const current = sentences[currentIndex];
  const completedCount = sentences.filter((s) => s.completed).length;

  const handleNext = () => {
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

      <button onClick={handleNext} disabled={currentIndex >= sentences.length - 1}>
        Next
      </button>
    </div>
  );
}
