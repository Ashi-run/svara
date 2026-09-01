import { useEffect, useState, useCallback } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

/**
 * Pings the real /health endpoint on mount and every 15s while unhealthy
 * (stops polling once healthy, to avoid needless traffic).
 *
 * status: 'checking' | 'healthy' | 'unreachable' | 'adapter-missing' | 'model-failed'
 *
 * Note: the backend's startup event blocks until the model finishes
 * loading (or fails), so the server won't even accept connections during
 * that window - which means "unreachable" during startup is the correct,
 * expected state, not a bug. Once the port is listening, /health already
 * reflects the final ready state immediately.
 */
export function useBackendHealth() {
  const [status, setStatus] = useState("checking");
  const [detail, setDetail] = useState(null);

  const check = useCallback(async () => {
    setStatus("checking");
    try {
      const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) {
        setStatus("unreachable");
        return;
      }
      const data = await res.json();
      setDetail(data);
      if (data.ready) {
        setStatus("healthy");
      } else if (!data.model) {
        setStatus("model-failed");
      } else {
        setStatus("adapter-missing");
      }
    } catch {
      setStatus("unreachable");
    }
  }, []);

  useEffect(() => {
    check();
    const interval = setInterval(() => {
      setStatus((current) => {
        if (current !== "healthy") check();
        return current;
      });
    }, 15000);
    return () => clearInterval(interval);
  }, [check]);

  return { status, detail, retry: check };
}
