import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

/**
 * Pings the real /health endpoint on mount and every 15s while unhealthy
 * (stops polling once healthy, to avoid needless traffic). Returns
 * 'checking' | 'healthy' | 'unreachable' - never fakes a status.
 */
export function useBackendHealth() {
  const [status, setStatus] = useState("checking");

  useEffect(() => {
    let cancelled = false;
    let interval;

    const check = async () => {
      try {
        const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(4000) });
        if (!cancelled) setStatus(res.ok ? "healthy" : "unreachable");
      } catch {
        if (!cancelled) setStatus("unreachable");
      }
    };

    check();
    interval = setInterval(() => {
      // Only keep polling while unreachable - stop once confirmed healthy.
      setStatus((current) => {
        if (current !== "healthy") check();
        return current;
      });
    }, 15000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return status;
}
