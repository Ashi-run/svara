import { Sun, Moon, UserRound } from "lucide-react";
import Logo from "./Logo";
import BackendStatusDot from "./BackendStatusDot";

/**
 * Slim, persistent app bar - real logo (falls back gracefully if the asset
 * isn't in place yet), theme toggle, and a quick profile shortcut. Tab
 * switching lives in BottomNav.jsx. Same component name/import path as
 * before (App.jsx still `import TopNav from "./components/TopNav"`).
 */
export default function TopNav({ dark, onToggleDark, onProfileClick }) {
  return (
    <div className="app-bar">
      <div className="app-bar-inner">
        <Logo size={32} />
        <div className="app-bar-actions">
          <BackendStatusDot />
          <button
            onClick={onToggleDark}
            aria-label="Toggle dark mode"
            className="app-bar-icon-btn"
          >
            {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button
            onClick={onProfileClick}
            aria-label="Profile"
            className="app-bar-icon-btn"
          >
            <UserRound className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
