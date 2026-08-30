import { motion } from "framer-motion";

export default function ProgressRing({ pct, size = 84 }) {
  const radius = (size / 2) * 0.81;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, pct)) / 100) * circumference;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="progress-ring">
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke="var(--ring-track, #E3DFD6)"
        strokeWidth="8"
      />
      <motion.circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke="#3E6B64"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.9, ease: "easeOut" }}
        transform={`rotate(-90 ${center} ${center})`}
      />
      <text x={center} y={center + 5} textAnchor="middle" fontSize="18" fontWeight="600" fill="currentColor">
        {Math.round(pct)}%
      </text>
    </svg>
  );
}
