export default function AccuracyTrendChart({ points }) {
  if (!points || points.length < 2) {
    return (
      <p className="exercise-sub" style={{ margin: "6px 0 0" }}>
        Not enough sessions yet to chart a trend — practice a few more times.
      </p>
    );
  }

  const width = 320;
  const height = 120;
  const padding = 10;
  const maxVal = 100;
  const minVal = 0;

  const stepX = (width - padding * 2) / (points.length - 1);
  const coords = points.map((p, i) => {
    const x = padding + i * stepX;
    const y = height - padding - ((p - minVal) / (maxVal - minVal)) * (height - padding * 2);
    return [x, y];
  });

  const linePath = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x} ${y}`).join(" ");
  const areaPath =
    `M ${coords[0][0]} ${height - padding} ` +
    coords.map(([x, y]) => `L ${x} ${y}`).join(" ") +
    ` L ${coords[coords.length - 1][0]} ${height - padding} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="accuracy-chart">
      <path d={areaPath} fill="rgba(62, 107, 100, 0.12)" />
      <path d={linePath} fill="none" stroke="#3E6B64" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {coords.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3" fill="#3E6B64" />
      ))}
    </svg>
  );
}
