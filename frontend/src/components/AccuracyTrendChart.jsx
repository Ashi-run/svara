import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from "recharts";

export default function AccuracyTrendChart({ points }) {
  if (!points || points.length < 2) {
    return (
      <p className="exercise-sub" style={{ margin: "6px 0 0" }}>
        Not enough sessions yet to chart a trend — practice a few more times.
      </p>
    );
  }

  const data = points.map((p, i) => ({ session: i + 1, accuracy: Math.round(p) }));

  return (
    <div style={{ width: "100%", height: 130, marginTop: 8 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -28, bottom: 0 }}>
          <defs>
            <linearGradient id="accuracyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3E6B64" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#3E6B64" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E3DFD6" vertical={false} />
          <XAxis dataKey="session" tick={{ fontSize: 10, fill: "#9A968D" }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#9A968D" }} axisLine={false} tickLine={false} width={28} />
          <Tooltip
            contentStyle={{ borderRadius: 10, border: "1px solid #E3DFD6", fontSize: 12 }}
            formatter={(value) => [`${value}%`, "Accuracy"]}
          />
          <Area
            type="monotone"
            dataKey="accuracy"
            stroke="#3E6B64"
            strokeWidth={2.5}
            fill="url(#accuracyFill)"
            dot={{ r: 3, fill: "#3E6B64" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
