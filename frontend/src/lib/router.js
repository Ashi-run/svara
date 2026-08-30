import { useEffect, useState, useCallback } from "react";

/**
 * Minimal hash-based router. No new dependency (avoids repeating the
 * framer-motion install friction), and hash routes work on any static host
 * with zero server config - a clean-URL router (react-router in history
 * mode) would 404 on refresh for /practice, /progress etc. unless the host
 * is configured with SPA fallback, which we can't assume for a faculty-demo
 * deployment.
 *
 * Usage:
 *   const { path, navigate } = useRoute("/home");
 *   navigate("/practice");
 */
function normalize(path) {
  if (!path || path === "#" || path === "") return "/home";
  return path.startsWith("/") ? path : "/" + path;
}

function readHash() {
  return normalize(window.location.hash.replace(/^#/, ""));
}

export function useRoute(defaultPath = "/home") {
  const [path, setPath] = useState(() => {
    const current = readHash();
    return current === "/home" && !window.location.hash ? defaultPath : current;
  });

  useEffect(() => {
    const onHashChange = () => setPath(readHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = useCallback((next) => {
    const normalized = normalize(next);
    if (window.location.hash.replace(/^#/, "") !== normalized) {
      window.location.hash = normalized;
    } else {
      setPath(normalized);
    }
  }, []);

  return { path, navigate };
}
