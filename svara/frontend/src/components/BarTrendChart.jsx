import { motion } from "framer-motion";

/**
 * Replaces AccuracyTrendChart.jsx (a smoothed area/line chart) everywhere
 * it was used. The redesign doc calls this out specifically: "the curved
 * graph implies continuous speech quality" between what are really
 * discrete, independent sessions/attempts - a curve visually invents data
 * points that were never measured. Bars make each real value a distinct,
 * separate fact.
 *
 * `data`: [{ label, value }] where value is 0-100 or null (no data that
 * day/attempt - rendered as a dashed ghost bar, never as a 0%, since 0
 * would falsely read as "practiced and failed completely").
 * `showAverage`: draws a dashed reference line at the mean of the real
 * values present - computed from the same data being charted, not an
 * externally imposed clinical target.
 */
export default function BarTrendChart({ data, showAverage = false, height = 132 }) {
  if (!data || data.length === 0) {
    return (
      <p className="exercise-sub" style={{ margin: "6px 0 0" }}>
        Not enough sessions yet to chart a trend — practice a few more times.
      </p>
    );
  }

  const scored = data.filter((d) => typeof d.value === "number");
  const average = scored.length ? scored.reduce((s, d) => s + d.value, 0) / scored.length : null;

  return (
    <div className="bar-trend-chart" style={{ height }}>
      {showAverage && average !== null && (
        <div className="bar-trend-avg-line" style={{ bottom: `${20 + (average / 100) * (height - 36)}px` }}>
          <span>Your avg {Math.round(average)}%</span>
        </div>
      )}
      <div className="bar-trend-bars">
        {data.map((d, i) => {
          const hasValue = typeof d.value === "number";
          return (
            <div key={i} className="bar-trend-col">
              <div className="bar-trend-track">
                {hasValue ? (
                  <motion.div
                    className="bar-trend-fill"
                    initial={{ height: "2%" }}
                    animate={{ height: `${Math.max(4, d.value)}%` }}
                    transition={{ delay: i * 0.04, duration: 0.4, ease: "easeOut" }}
                  >
                    <span className="bar-trend-value">{Math.round(d.value)}</span>
                  </motion.div>
                ) : (
                  <div className="bar-trend-ghost" />
                )}
              </div>
              <span className="bar-trend-label">{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
