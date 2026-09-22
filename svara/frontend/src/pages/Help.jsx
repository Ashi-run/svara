import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Mail,
  ChevronDown,
  Settings as SettingsIcon,
  ShieldCheck,
  Stethoscope,
  Info,
  LifeBuoy,
} from "lucide-react";
import Illustration from "../components/Illustration";
import { useBackendHealth } from "../hooks/useBackendHealth";
import { APP_VERSION } from "../lib/appInfo";

/**
 * Help & Support, matched to the Visily mockup layout (hero, search,
 * contact, FAQ, quick resources, feedback banner) - but every tile here
 * does something real. The mockup's "Chat with us / typical response in 5
 * mins" and "Call Help Center" imply live staffed support channels this
 * project doesn't have; rather than fabricate an SLA or a phone number
 * nobody answers, "Get in Touch" is one honest, functional mailto: link.
 * Likewise "Video Guides" (no videos exist) was dropped, and "Privacy
 * Policy" - there's no separate policy page - shows the actual consent
 * text from ConsentScreen.jsx inline instead of linking somewhere that
 * doesn't exist.
 */
const FAQS = [
  {
    q: "How often should I practice?",
    a: "Today's guided session is designed to take about 8 minutes. Consistency (a short session most days) matters more than doing one long session occasionally.",
  },
  {
    q: "Can I use the app without my clinician?",
    a: "Yes. Every exercise, the Practice Library, and Progress tracking work fully on your own. Linking a clinician's account adds shared reports and homework, but isn't required.",
  },
  {
    q: "Is my data private?",
    a: "Recordings are stored on this device unless you're connected to a clinician's account. A recording is sent to the analysis backend only when you tap Transcribe/Analyze, to generate your transcript and score - it isn't shared anywhere else without your consent.",
  },
  {
    q: "What is \"Speech Mirror\"?",
    a: "A live-camera exercise (Practice Library) that shows your lips and jaw alongside a placement guide, so you can see your mouth shape while you practice, not just hear the result.",
  },
  {
    q: "Why does a score sometimes say \"Could not confidently score\"?",
    a: "That means the recording was too quiet, too short, or unclear enough that comparing it to a target wouldn't be a fair or accurate result - it's shown rather than guessing at a number.",
  },
];

export default function Help({ navigate }) {
  const [query, setQuery] = useState("");
  const [openFaq, setOpenFaq] = useState(0);
  const [openPanel, setOpenPanel] = useState(null);
  const { status } = useBackendHealth();

  const filteredFaqs = query.trim()
    ? FAQS.filter((f) => `${f.q} ${f.a}`.toLowerCase().includes(query.trim().toLowerCase()))
    : FAQS;

  const resources = [
    { id: "settings", icon: SettingsIcon, title: "App Settings", kind: "link", path: "/profile" },
    { id: "clinician", icon: Stethoscope, title: "Clinician Dashboard", kind: "link", path: "/clinician" },
    {
      id: "privacy",
      icon: ShieldCheck,
      title: "Privacy & Data",
      kind: "panel",
      body: "This app records your voice to help build personalized speech tools. Recordings are stored only on this device (or the folder you choose) unless you're connected to a clinician's account. You can stop at any time, and nothing is shared without your consent.",
    },
    {
      id: "about",
      icon: Info,
      title: "About Svara",
      kind: "panel",
      body: `Svara v${APP_VERSION} · Built for CLP speech care. Analysis backend: ${
        status === "healthy" ? "connected" : status === "checking" ? "checking connection…" : "not connected right now"
      }.`,
    },
  ];

  return (
    <div className="app-shell help-shell">
      <div className="home-v2-topbar">
        <h1 className="session-header-title">Help &amp; Support</h1>
        <span className="home-v2-connected">
          <span className={`home-v2-connected-dot${status !== "healthy" ? " is-offline" : ""}`} />
          {status === "healthy" ? "Connected" : status === "checking" ? "Checking" : "Offline"}
        </span>
      </div>

      <div className="help-hero">
        <Illustration name="help" zone={null} accentColor="var(--svara-lavender)" accentSoft="var(--svara-lavender-soft)" size={92} />
        <h2 className="help-hero-title">How can we help?</h2>
        <p className="help-hero-sub">Search common questions or reach us directly.</p>
      </div>

      <div className="help-search">
        <Search className="w-4 h-4" style={{ color: "#9a968d", flexShrink: 0 }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search topics or FAQs…"
          aria-label="Search help topics"
        />
      </div>

      <p className="home-v2-section-title" style={{ marginBottom: 8 }}>
        Get in Touch
      </p>
      <a
        className="help-contact-row"
        href="mailto:support@svarahealth.app?subject=Svara%20Support"
      >
        <span className="progress-recent-icon" style={{ background: "var(--svara-sky-soft)", color: "#2e7ab5" }}>
          <Mail className="w-4 h-4" />
        </span>
        <span style={{ flex: 1 }}>
          <span className="progress-recent-title" style={{ textTransform: "none" }}>
            Email Us
          </span>
          <span className="progress-recent-sub">Opens your mail app - we read every message</span>
        </span>
      </a>

      <p className="home-v2-section-title" style={{ margin: "18px 0 8px" }}>
        Frequently Asked Questions
      </p>
      {filteredFaqs.length === 0 && (
        <p className="exercise-sub">No FAQ matches "{query}" - try Email Us above.</p>
      )}
      <div className="help-faq-list">
        {filteredFaqs.map((f, i) => {
          const isOpen = openFaq === i;
          return (
            <div key={f.q} className="help-faq-item">
              <button className="help-faq-question" onClick={() => setOpenFaq(isOpen ? null : i)}>
                <span>{f.q}</span>
                <ChevronDown className={`w-4 h-4 help-faq-chevron${isOpen ? " help-faq-chevron-open" : ""}`} />
              </button>
              <AnimatePresence>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    style={{ overflow: "hidden" }}
                  >
                    <p className="help-faq-answer">{f.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <p className="home-v2-section-title" style={{ margin: "18px 0 8px" }}>
        Quick Resources
      </p>
      <div className="help-resource-grid">
        {resources.map((r) => {
          const Icon = r.icon;
          return (
            <button
              key={r.id}
              className="help-resource-tile"
              onClick={() => (r.kind === "link" ? navigate?.(r.path) : setOpenPanel(openPanel === r.id ? null : r.id))}
            >
              <Icon className="w-5 h-5" style={{ color: "#2c6e58" }} />
              <span>{r.title}</span>
            </button>
          );
        })}
      </div>
      <AnimatePresence>
        {resources
          .filter((r) => r.kind === "panel" && openPanel === r.id)
          .map((r) => (
            <motion.div
              key={r.id}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              style={{ overflow: "hidden" }}
            >
              <p className="help-resource-panel">{r.body}</p>
            </motion.div>
          ))}
      </AnimatePresence>

      <a className="help-feedback-banner" href="mailto:support@svarahealth.app?subject=Svara%20Feedback">
        <LifeBuoy className="w-7 h-7" style={{ color: "#fff" }} />
        <p className="help-feedback-title">Found a bug?</p>
        <p className="help-feedback-sub">Help us improve Svara by reporting issues or suggesting features.</p>
        <span className="help-feedback-cta">Submit Feedback</span>
      </a>

      <p className="help-footer">
        SVARA V{APP_VERSION} · BUILT FOR CLP CARE
      </p>
    </div>
  );
}
