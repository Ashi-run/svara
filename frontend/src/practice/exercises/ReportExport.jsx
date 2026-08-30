import { useState } from "react";
import { generateWeeklyReport } from "../../lib/pdfReport";

export default function ReportExport({ onBack }) {
  const [patientName, setPatientName] = useState("");
  const [generated, setGenerated] = useState(false);

  const handleGenerate = () => {
    generateWeeklyReport({ patientName: patientName.trim() || "Patient" });
    setGenerated(true);
  };

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>SLP Progress Report</h2>
      <p className="exercise-sub">
        Export a weekly summary PDF to share with your Speech-Language Pathologist.
      </p>

      <label className="deck-add-form" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <span className="rating-label" style={{ marginBottom: 6 }}>
          Patient name (for the report header)
        </span>
        <input
          className="deck-input"
          value={patientName}
          onChange={(e) => setPatientName(e.target.value)}
          placeholder="e.g. Alex"
        />
      </label>

      <button onClick={handleGenerate}>Generate & download PDF</button>

      {generated && <p className="upload-success">Report downloaded ✓</p>}

      <p className="exercise-sub" style={{ marginTop: 20 }}>
        The report currently includes practice streak and self-reported voice fatigue. Accuracy
        and WER trend charts will be added once the backend's inference endpoint is connected.
      </p>
    </div>
  );
}
