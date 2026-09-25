import { motion } from "framer-motion";
import { Home, Dumbbell, TrendingUp, HelpCircle } from "lucide-react";

// Reduced from 5 tabs to the 4 the redesign doc recommends: patients
// shouldn't have a permanent nav slot for "Reconstruct" (renamed and moved
// into Practice - see App.jsx/PracticeHub) or for clinician-facing surfaces.
// Each tab carries its own accent color per the design-system doc (Today =
// Emerald, Practice = Sky Blue, Progress = Coral, Help = Purple) instead of
// the whole nav turning a single green when active.
const TABS = [
  { path: "/home", label: "Today", icon: Home, color: "#2c6e58" },
  { path: "/practice", label: "Practice", icon: Dumbbell, color: "#3d8fd1" },
  { path: "/progress", label: "Progress", icon: TrendingUp, color: "#e2694b" },
  { path: "/help", label: "Help", icon: HelpCircle, color: "#8a6fc9" },
];

export default function BottomNav({ active, onNavigate }) {
  const activeTab = TABS.find((tab) => active === tab.path || active.startsWith(tab.path + "/"));

  return (
    <nav
      className="bottom-nav-float"
      role="navigation"
      aria-label="Main"
      style={{ "--nav-active-color": activeTab?.color || "#2c6e58" }}
    >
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
