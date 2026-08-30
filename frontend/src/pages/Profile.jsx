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
} from "lucide-react";
import { getSetting } from "../lib/db";

export default function Profile({ navigate, dark, toggleDark }) {
  const [consentAccepted, setConsentAccepted] = useState(null);
  const [toolsOpen, setToolsOpen] = useState(false);

  useEffect(() => {
    getSetting("consentAccepted", false).then(setConsentAccepted).catch(() => {});
  }, []);

  return (
    <div className="app-shell">
      <header>
        <h1>Profile</h1>
      </header>

      {/* No real user-identity system exists yet (no stored name/photo) -
          honest generic avatar rather than a fabricated name/photo. */}
      <div className="profile-avatar-block">
        <div className="profile-avatar">
          <UserRound className="w-8 h-8" />
        </div>
        <div>
          <p className="profile-avatar-name">Svara patient</p>
          <p className="exercise-sub" style={{ margin: 0 }}>
            No account system yet — practice data stays on this device.
          </p>
        </div>
      </div>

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
    </div>
  );
}
