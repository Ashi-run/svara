import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sun,
  Moon,
  ClipboardList,
  Stethoscope,
  ChevronRight,
  ChevronDown,
  UserRound,
  ShieldCheck,
  Heart,
} from "lucide-react";
import { getSetting, getAllSessionHistory } from "../lib/db";
import { getStreakState } from "../lib/streaks";
import { getOrCreatePatientId } from "../lib/patientId";

const APP_VERSION = "0.1.0"; // keep in sync with frontend/package.json

const BADGE_LABELS = { 3: "3-day streak", 7: "1-week streak", 14: "2-week streak", 30: "1-month streak" };

function speechLevelFrom(avgAccuracy) {
  if (avgAccuracy === null) return null;
  if (avgAccuracy >= 80) return "Strong progress";
  if (avgAccuracy >= 55) return "Developing steadily";
  return "Building foundations";
}

export default function Profile({ navigate, dark, toggleDark, viewMode, setViewMode }) {
  const [consentAccepted, setConsentAccepted] = useState(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [patientId, setPatientId] = useState(null);
  const [stats, setStats] = useState({
    totalSessions: 0,
    avgAccuracy: null,
    daysPracticed: 0,
    totalMinutes: 0,
    sessionsWithDuration: 0,
  });

  useEffect(() => {
    getSetting("consentAccepted", false).then(setConsentAccepted).catch(() => {});

    // Real, persisted local identifier - no account system exists, so this
    // is generated once and stored locally rather than fabricated per view.
    getOrCreatePatientId().then(setPatientId).catch(() => {});

    getAllSessionHistory().then((rows) => {
      const withAccuracy = rows.filter((r) => typeof r.accuracyPct === "number");
      const avg =
        withAccuracy.length > 0
          ? withAccuracy.reduce((s, r) => s + r.accuracyPct, 0) / withAccuracy.length
          : null;
      const uniqueDays = new Set(rows.map((r) => (r.date || "").slice(0, 10)));
      const withDuration = rows.filter((r) => typeof r.durationSec === "number");
      const totalMinutes = withDuration.reduce((s, r) => s + r.durationSec, 0) / 60;
      setStats({
        totalSessions: rows.length,
        avgAccuracy: avg,
        daysPracticed: uniqueDays.size,
        totalMinutes,
        sessionsWithDuration: withDuration.length,
      });
    }).catch(() => {});
  }, []);

  const streak = getStreakState();

  return (
    <div className="app-shell">
      <header>
        <h1>Profile</h1>
      </header>

      <div className="profile-avatar-block">
        <div className="profile-avatar">
          <UserRound className="w-8 h-8" />
        </div>
        <div>
          <p className="profile-avatar-name">Svara patient</p>
          <p className="exercise-sub" style={{ margin: 0 }}>
            {patientId || "Generating ID…"} — practice data stays on this device.
          </p>
        </div>
      </div>

      <div className="stats-row">
        <div className="stats-cell">
          <span className="stats-value">{stats.totalSessions}</span>
          <span className="stats-label">Recordings</span>
        </div>
        <div className="stats-cell">
          <span className="stats-value">
            {stats.avgAccuracy !== null ? `${Math.round(stats.avgAccuracy)}%` : "—"}
          </span>
          <span className="stats-label">Avg accuracy</span>
        </div>
        <div className="stats-cell">
          <span className="stats-value">{streak?.currentStreak ?? 0}</span>
          <span className="stats-label">Day streak</span>
        </div>
      </div>

      {stats.sessionsWithDuration > 0 && (
        <p className="exercise-sub" style={{ marginTop: -10, marginBottom: 14 }}>
          {Math.round(stats.totalMinutes)} practice minute{Math.round(stats.totalMinutes) === 1 ? "" : "s"} tracked
          (duration tracking only covers sessions since this update — earlier sessions aren't counted).
        </p>
      )}

      {streak?.badges?.length > 0 && (
        <div className="analysis-card" style={{ marginBottom: 12 }}>
          <span className="sentence-label">Achievements</span>
          <div className="badge-row" style={{ marginTop: 8 }}>
            {streak.badges.map((b) => (
              <span key={b} className="badge-pill">
                🏅 {BADGE_LABELS[b] || `${b}-day streak`}
              </span>
            ))}
          </div>
        </div>
      )}

      {stats.avgAccuracy !== null && (
        <div className="analysis-card" style={{ marginBottom: 12 }}>
          <span className="sentence-label">Speech level</span>
          <p className="dashboard-exercise-title" style={{ marginBottom: 2 }}>
            {speechLevelFrom(stats.avgAccuracy)}
          </p>
          <p className="exercise-sub" style={{ margin: 0 }}>
            A rough guide from your recent accuracy trend — not a clinical assessment.
          </p>
        </div>
      )}

      <div className="analysis-card" style={{ marginBottom: 12 }}>
        <span className="sentence-label">Appearance</span>
        <button className="profile-row-btn" onClick={toggleDark}>
          <span className="profile-row-left">
            {dark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            Dark mode
          </span>
          <span className="profile-toggle-state">{dark ? "On" : "Off"}</span>
        </button>
      </div>

      {viewMode && setViewMode && (
        <div className="analysis-card" style={{ marginBottom: 12 }}>
          <span className="sentence-label">Home screen</span>
          <button
            className="profile-row-btn"
            onClick={() => setViewMode(viewMode === "parent" ? "patient" : "parent")}
          >
            <span className="profile-row-left">
              <Heart className="w-4 h-4" />
              Parent view
            </span>
            <span className="profile-toggle-state">{viewMode === "parent" ? "On" : "Off"}</span>
          </button>
          <p className="exercise-sub" style={{ margin: "8px 0 0" }}>
            A plain-language home screen for a parent or caregiver — streak and practice
            frequency, no clinical scores. Full Progress details are always available separately.
          </p>
        </div>
      )}

      <div className="analysis-card" style={{ marginBottom: 12 }}>
        <span className="sentence-label">
          <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
          Consent
        </span>
        <p className="exercise-sub" style={{ margin: "6px 0 0" }}>
          {consentAccepted === null
            ? "Loading…"
            : consentAccepted
            ? "You've accepted the data-collection consent form."
            : "Consent not yet recorded."}
        </p>
      </div>

      <div className="analysis-card">
        <button
          className="profile-row-btn"
          style={{ borderTop: "none" }}
          onClick={() => setToolsOpen((o) => !o)}
        >
          <span className="profile-row-left">
            <Stethoscope className="w-4 h-4" />
            Clinical &amp; research tools
          </span>
          {toolsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
        <AnimatePresence>
          {toolsOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              style={{ overflow: "hidden" }}
            >
              <button className="profile-row-btn" onClick={() => navigate("/data-collection")}>
                <span className="profile-row-left">
                  <ClipboardList className="w-4 h-4" />
                  Data Collection
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button className="profile-row-btn" onClick={() => navigate("/clinician")}>
                <span className="profile-row-left">
                  <Stethoscope className="w-4 h-4" />
                  Clinician Dashboard
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <p className="profile-version">Svara v{APP_VERSION}</p>
    </div>
  );
}
