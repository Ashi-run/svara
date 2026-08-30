import { useEffect, useState } from "react";
import { saveRating, getTodayRatings } from "../lib/selfEval";

const EMOJIS = ["😣", "😕", "😐", "🙂", "😄"];

export default function SelfEvalWidget() {
  const [ratings, setRatings] = useState({});

  useEffect(() => {
    setRatings(getTodayRatings());
  }, []);

  const rate = (phase, score) => {
    setRatings(saveRating(phase, score));
  };

  return (
    <div className="self-eval-widget">
      <RatingRow
        label="How tired does your voice feel — before?"
        value={ratings.pre}
        onSelect={(s) => rate("pre", s)}
      />
      <RatingRow
        label="How tired does your voice feel — after?"
        value={ratings.post}
        onSelect={(s) => rate("post", s)}
      />
    </div>
  );
}

function RatingRow({ label, value, onSelect }) {
  return (
    <div className="rating-row">
      <span className="rating-label">{label}</span>
      <div className="emoji-row">
        {EMOJIS.map((e, i) => {
          const score = i + 1;
          return (
            <button
              key={score}
              className={`emoji-btn ${value === score ? "selected" : ""}`}
              onClick={() => onSelect(score)}
              aria-label={`Rate ${score} of 5`}
            >
              {e}
            </button>
          );
        })}
      </div>
    </div>
  );
}
