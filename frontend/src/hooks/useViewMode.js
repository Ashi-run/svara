import { useEffect, useState, useCallback } from "react";
import { getSetting, setSetting } from "../lib/db";

/**
 * Same pattern as useDarkMode: one instance lives in App.jsx, passed down
 * as props to Profile (which renders the toggle) and read directly by
 * App.jsx's router to decide whether "/home" renders Home or ParentView.
 */
export function useViewMode() {
  const [viewMode, setViewModeState] = useState("patient"); // "patient" | "parent"
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getSetting("viewMode", "patient").then((saved) => {
      if (!cancelled) {
        setViewModeState(saved || "patient");
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setViewMode = useCallback((mode) => {
    setViewModeState(mode);
    setSetting("viewMode", mode);
  }, []);

  return { viewMode, setViewMode, loaded };
}
