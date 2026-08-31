import { WifiOff } from "lucide-react";
import { useBackendHealth } from "../hooks/useBackendHealth";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function BackendStatusBanner() {
  const status = useBackendHealth();

  if (status !== "unreachable") return null;

  return (
    <div className="w-full text-sm px-4 py-2.5 flex items-center justify-center gap-2 text-center bg-[#FBEEEA] dark:bg-[#3A2A22] text-[#8A3E2A] dark:text-[#E9A88E]">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Backend not reachable at {API_URL} — using offline mock responses.</span>
    </div>
  );
}
