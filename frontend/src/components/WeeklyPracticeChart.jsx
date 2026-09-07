import { motion } from "framer-motion";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dayKey(d) {
  // Same crash class fixed in MonthCalendar.jsx: an invalid Date throws a
  // RangeError on .toISOString() instead of failing gracefully. This chart
  // renders on the Progress page too, so it was an equally real source of
  // the "Progress page crashes" report.
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export default function WeeklyPracticeChart({ sessionDates }) {
  const today = new Date();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    days.push(d);
  }

  const countByDay = {};
  sessionDates.forEach((d) => {
    const key = dayKey(new Date(d));
    if (!key) return;
    countByDay[key] = (countByDay[key] || 0) + 1;
  });

  const counts = days.map((d) => countByDay[dayKey(d)] || 0);
  const maxCount = Math.max(1, ...counts);

  return (
    <div className="weekly-chart">
      {days.map((d, i) => {
        const count = counts[i];
        const heightPct = (count / maxCount) * 100;
        const isToday = i === days.length - 1;
        return (
          <div key={i} className="weekly-chart-col">
            <div className="weekly-chart-bar-track">
              <motion.div
                className={`weekly-chart-bar${count > 0 ? " weekly-chart-bar-active" : ""}`}
                initial={{ height: "4%" }}
                animate={{ height: `${count > 0 ? heightPct : 4}%` }}
                transition={{ delay: i * 0.05, duration: 0.5, ease: "easeOut" }}
              />
            </div>
            <span className={`weekly-chart-label${isToday ? " weekly-chart-label-today" : ""}`}>
              {DAY_LABELS[d.getDay()]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
