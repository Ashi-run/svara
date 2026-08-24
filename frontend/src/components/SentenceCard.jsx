export default function SentenceCard({ sentence }) {
  if (!sentence) return null;
  return (
    <div className="sentence-card">
      <span className="sentence-label">Say this out loud</span>
      <p className="sentence-text">{sentence.text}</p>
      {sentence.completed && (
        <span className="completed-badge">
          ✓ Recorded ({sentence.takeCount} take{sentence.takeCount > 1 ? "s" : ""})
        </span>
      )}
    </div>
  );
}
