import { useState } from "react";
import { HelpCircle, Search, Mail, ChevronDown, MessageSquareWarning } from "lucide-react";

/**
 * Real Help & Support screen (previously the "Help" bottom-nav tab just
 * opened Profile/Settings - Profile is still reachable via the profile
 * icon in the top bar, see App.jsx/TopNav).
 *
 * Adapted from the Visily reference: "Chat with us" / "Call Help Center"
 * implied live support infrastructure this offline capstone app doesn't
 * have, so those became a single real contact method (email, via a
 * mailto: link) instead of a fabricated live-chat widget. FAQ content
 * below is genuine documentation about how SVARA actually works, not
 * simulated user data.
 */
const FAQS = [
  {
    q: "How often should I practice?",
    a: "Most patients see the best results with one guided session (about 8 minutes) every day. Consistency matters more than session length.",
  },
  {
    q: "Can I use the app without my clinician?",
    a: "Yes - the guided daily session, Practice Library, and games all work without a clinician account. If your SLP assigns homework from the Clinician Dashboard, it will show up on your Today screen.",
  },
  {
    q: "Is my data private?",
    a: "Recordings and scores are processed on-device using a local speech model - nothing is sent to a third party. Your SLP can only see what you or your clinician explicitly shares from the Progress Report.",
  },
  {
    q: "What is \"Speech Mirror\"?",
    a: "It's a live camera view so you can watch your own lip and jaw placement while you practice a word, similar to using a real mirror during a therapy session.",
  },
];

const APP_VERSION = "SVARA v2.0.0 · Built for CLP care";
const SUPPORT_EMAIL = "support@example.com"; // placeholder - replace with a real support address before shipping

export default function Help() {
  const [query, setQuery] = useState("");
  const [openIndex, setOpenIndex] = useState(null);

  const filteredFaqs = FAQS.filter(
    (f) => !query.trim() || f.q.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="app-shell">
      <header>
        <h1 className="display-heading" style={{ fontSize: 22 }}>Help &amp; Support</h1>
      </header>

      <div className="help-search-hero">
        <div className="icon-circle icon-circle-lg" style={{ background: "var(--svara-emerald-soft)", margin: "4px auto 10px" }}>
          <HelpCircle className="w-6 h-6" style={{ color: "var(--ink-deep)" }} />
        </div>
        <h2 className="display-heading" style={{ fontSize: 20, margin: "0 0 4px" }}>How can we help?</h2>
        <p className="exercise-sub">Search common questions or reach out directly.</p>
      </div>

      <div className="library-search">
        <Search className="w-4 h-4" style={{ color: "#9a968d" }} />
        <input
          placeholder="Search topics or FAQs..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search help topics"
        />
      </div>

      <p className="eyebrow-label" style={{ margin: "14px 0 8px" }}>Direct support</p>
      <a className="help-contact-row" href={`mailto:${SUPPORT_EMAIL}`}>
        <div className="icon-circle" style={{ background: "var(--svara-sky-soft)" }}>
          <Mail className="w-4 h-4" style={{ color: "#2f7bb0" }} />
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>Email Support</p>
          <p className="exercise-sub" style={{ margin: 0 }}>{SUPPORT_EMAIL}</p>
        </div>
      </a>
      <a className="help-contact-row" href={`mailto:${SUPPORT_EMAIL}?subject=SVARA%20feedback`}>
        <div className="icon-circle" style={{ background: "var(--svara-coral-soft)" }}>
          <MessageSquareWarning className="w-4 h-4" style={{ color: "#c1502e" }} />
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>Report a Problem</p>
          <p className="exercise-sub" style={{ margin: 0 }}>Found a bug or have an idea? Let us know.</p>
        </div>
      </a>

      <p className="eyebrow-label" style={{ margin: "14px 0 8px" }}>Frequently asked questions</p>
      {filteredFaqs.map((f, i) => (
        <div key={f.q} className="help-faq-item">
          <button className="help-faq-question" onClick={() => setOpenIndex(openIndex === i ? null : i)}>
            {f.q}
            <ChevronDown className="w-4 h-4" style={{ transform: openIndex === i ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
          </button>
          {openIndex === i && (
            <p className="exercise-sub" style={{ margin: "8px 0 0" }}>{f.a}</p>
          )}
        </div>
      ))}
      {filteredFaqs.length === 0 && <p className="exercise-sub">No FAQs match that search.</p>}

      <p className="exercise-sub" style={{ textAlign: "center", margin: "20px 0 8px" }}>{APP_VERSION}</p>
    </div>
  );
}
