import { useMemo, useState } from "react";
import { Search, Copy, Check } from "lucide-react";

/**
 * "Recording Analysis: 2.5 minutes becomes only a few sentences... never
 * truncate transcript, display full transcript, scrollable transcript,
 * search inside transcript, copy transcript."
 *
 * The actual truncation was a backend bug (Whisper's 30s window - see
 * model.py's transcribe_long) which is now fixed server-side; this
 * component is the other half of the requirement - once the full
 * transcript arrives, the UI has to actually be able to show all of it
 * (scroll), let a patient/clinician find something in a long transcript
 * (search), and get it out of the app (copy), rather than a plain <p> that
 * just grows the page forever.
 *
 * `taggedWords`: optional [{ word, status }] from lib/wordDiff.js, when a
 * target was set - rendered with the existing correct/incorrect coloring.
 * Falls back to plain words (no color) when there's no target, which is
 * exactly the free-form long-recording case this was built for.
 */
export default function TranscriptViewer({ text, taggedWords }) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const words = useMemo(() => {
    if (taggedWords) return taggedWords;
    return (text || "").split(/\s+/).filter(Boolean).map((word) => ({ word, status: "neutral" }));
  }, [text, taggedWords]);

  const matchCount = useMemo(() => {
    if (!query.trim()) return 0;
    const q = query.trim().toLowerCase();
    return words.filter((w) => w.word.toLowerCase().includes(q)).length;
  }, [words, query]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API can be denied/unavailable (permissions, non-secure
      // context) - fail quietly rather than throw; the text is still
      // fully visible and selectable by hand either way.
    }
  };

  return (
    <div className="transcript-viewer">
      <div className="transcript-toolbar">
        <div className="transcript-search">
          <Search className="w-3.5 h-3.5" style={{ color: "#9a968d", flexShrink: 0 }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcript…"
            aria-label="Search transcript"
          />
          {query.trim() && <span className="transcript-match-count">{matchCount}</span>}
        </div>
        <button className="transcript-copy-btn" onClick={handleCopy} aria-label="Copy transcript">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <div className="transcript-scroll">
        <p className="tagged-words-display">
          {words.map((w, i) => {
            const isMatch = query.trim() && w.word.toLowerCase().includes(query.trim().toLowerCase());
            return (
              <span key={i} className={`tagged-word tagged-word-${w.status}${isMatch ? " transcript-search-hit" : ""}`}>
                {w.word}
              </span>
            );
          })}
        </p>
      </div>

      <p className="transcript-meta">
        {words.length} word{words.length === 1 ? "" : "s"} - full transcript, never cut short.
      </p>
    </div>
  );
}
