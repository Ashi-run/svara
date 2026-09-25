import jsPDF from "jspdf";
import { getStreakState } from "./streaks";
import { getAllRatings } from "./selfEval";

// The mood/fatigue bottom sheet (components/MoodCheckSheet.jsx) can save a
// real 1-5 rating or the string "skipped" (patient dismissed it without
// answering) - this renders each honestly rather than printing "skipped/5".
function formatRating(value) {
  if (typeof value === "number") return `${value}/5`;
  if (value === "skipped") return "Skipped";
  return "—";
}

/* ============================================================================
   pdfReport.js
   ----------------------------------------------------------------------------
   Builds a one-page weekly summary PDF a patient/parent can hand to their
   SLP: streak/consistency, voice-fatigue self-ratings, and a note on where
   the accuracy/WER trend data will come from once the backend's inference
   endpoint is live. Pulls from the same locally-tracked data the Streak and
   Self-Evaluation widgets already show — nothing here is fabricated.
   ============================================================================ */

function last7DaysRatings() {
  const all = getAllRatings();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, ...(all[key] || {}) });
  }
  return days;
}

export function generateWeeklyReport({ patientName = "Patient" } = {}) {
  const streak = getStreakState();
  const ratings = last7DaysRatings();

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 48;
  let y = margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Svara — Weekly Practice Summary", margin, y);
  y += 22;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(100);
  doc.text(`Patient: ${patientName}`, margin, y);
  y += 14;
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, margin, y);
  y += 28;

  doc.setTextColor(20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Consistency", margin, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`Current streak: ${streak.currentStreak} day(s)`, margin, y);
  y += 14;
  doc.text(`Longest streak: ${streak.longestStreak} day(s)`, margin, y);
  y += 14;
  doc.text(
    `Badges earned: ${streak.badges.length > 0 ? streak.badges.join(", ") + " days" : "none yet"}`,
    margin,
    y
  );
  y += 30;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Self-reported voice fatigue (last 7 days)", margin, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Date", margin, y);
  doc.text("Before", margin + 140, y);
  doc.text("After", margin + 220, y);
  y += 12;
  doc.setDrawColor(210);
  doc.line(margin, y, margin + 320, y);
  y += 12;

  ratings.forEach((r) => {
    doc.text(r.date, margin, y);
    doc.text(formatRating(r.pre), margin + 140, y);
    doc.text(formatRating(r.post), margin + 220, y);
    y += 16;
  });

  y += 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Clarity / WER trend", margin, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(140);
  const note = doc.splitTextToSize(
    "Accuracy and word-error-rate trends will populate here automatically once the " +
      "backend's inference endpoint (fine-tuned Whisper LoRA) is connected. Currently " +
      "showing locally-tracked practice consistency only.",
    460
  );
  doc.text(note, margin, y);

  doc.save(`svara-weekly-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
