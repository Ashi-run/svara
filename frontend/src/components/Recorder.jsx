export default function Recorder({ status, elapsed, audioURL, micError, onStart, onStop, onReset }) {
  const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="recorder">
      {micError && <p className="mic-error">{micError}</p>}

      {status === "idle" && (
        <button className="record-btn" onClick={onStart}>
          ● Start recording
        </button>
      )}

      {status === "recording" && (
        <div className="recording-active">
          <span className="rec-indicator">● Recording… {formatTime(elapsed)}</span>
          <button className="stop-btn" onClick={onStop}>
            Stop
          </button>
        </div>
      )}

      {status === "recorded" && audioURL && (
        <div className="recorded-preview">
          <audio src={audioURL} controls />
          <button className="rerecord-btn" onClick={onReset}>
            Re-record
          </button>
        </div>
      )}
    </div>
  );
}
