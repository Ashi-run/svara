import { motion } from "framer-motion";
import { Home, Dumbbell, TrendingUp, HelpCircle } from "lucide-react";

// Reduced from 5 tabs to the 4 the redesign doc recommends: patients
// shouldn't have a permanent nav slot for "Reconstruct" (renamed and moved
// into Practice - see App.jsx/PracticeHub) or for clinician-facing surfaces.
const TABS = [
  { path: "/home", label: "Today", icon: Home },
  { path: "/practice", label: "Practice", icon: Dumbbell },
  { path: "/progress", label: "Progress", icon: TrendingUp },
  { path: "/profile", label: "Help", icon: HelpCircle },
];

export default function BottomNav({ active, onNavigate }) {
  return (
    <nav className="bottom-nav-float" role="navigation" aria-label="Main">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = active === tab.path || active.startsWith(tab.path + "/");
        return (
          <button
            key={tab.path}
            className={`bottom-nav-item${isActive ? " bottom-nav-item-active" : ""}`}
            onClick={() => onNavigate(tab.path)}
            aria-current={isActive ? "page" : undefined}
          >
            {isActive && (
              <motion.span
                layoutId="bottom-nav-pill"
                className="bottom-nav-pill"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            <Icon className="w-5 h-5" style={{ position: "relative", zIndex: 1 }} />
            <span style={{ position: "relative", zIndex: 1 }}>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
