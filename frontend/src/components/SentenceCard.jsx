export default function SentenceCard({ sentence }) {
  if (!sentence) return null;
  return (
    <div className="sentence-card">
      <span className="sentence-label">Say this out loud</span>
      <p className="sentence-text">{sentence.text}</p>
    </div>
  );
}
