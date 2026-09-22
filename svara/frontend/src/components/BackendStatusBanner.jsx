import { WifiOff, RefreshCw, AlertTriangle } from "lucide-react";
import { useBackendHealth } from "../hooks/useBackendHealth";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

/**
 * Real connectivity banner - never fakes "Connected". Shows nothing once
 * healthy (the persistent BackendStatusDot in the app bar covers the
 * positive state) - this banner only needs to explain what's wrong.
 */
export default function BackendStatusBanner() {
  const { status, detail, retry } = useBackendHealth();

  if (status === "healthy" || status === "checking") return null;

  const isUnreachable = status === "unreachable";

  let message;
  if (isUnreachable) {
    message = `Backend not reachable at ${API_URL} — using offline mock responses.`;
  } else if (status === "model-failed") {
    message = detail?.error
      ? `Backend model failed to load: ${detail.error}`
      : "Backend model failed to load — check the server logs.";
  } else {
    message = "Backend is running, but no trained adapter was found — set ADAPTER_DIR on the server and restart.";
  }

  return (
    <div className={`backend-status-banner ${isUnreachable ? "backend-status-error" : "backend-status-warn"}`}>
      {isUnreachable ? <WifiOff className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
      <span>{message}</span>
      <button className="backend-status-retry" onClick={retry}>
        <RefreshCw className="w-3.5 h-3.5" /> Retry
      </button>
    </div>
  );
}
