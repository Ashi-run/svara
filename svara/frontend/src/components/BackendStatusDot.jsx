import { useBackendHealth } from "../hooks/useBackendHealth";

const LABELS = {
  checking: "Checking…",
  healthy: "Connected",
  "adapter-missing": "No adapter",
  "model-failed": "Model error",
  unreachable: "Offline",
};

export default function BackendStatusDot() {
  const { status } = useBackendHealth();
  return (
    <span className="backend-status-dot-wrap" title={`Backend: ${LABELS[status]}`}>
      <span className={`backend-status-dot backend-status-dot-${status}`} />
      <span className="backend-status-dot-label">{LABELS[status]}</span>
    </span>
  );
}
