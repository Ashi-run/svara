const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function dayKey(d) {
  // `new Date(...).toISOString()` throws a RangeError on an invalid date
  // (e.g. a malformed or missing `date` field on an older history entry)
  // instead of returning something falsy - that uncaught throw during
  // render is what was crashing the whole Progress screen to blank.
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export default function MonthCalendar({ sessionDates }) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const monthName = today.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startWeekday = firstOfMonth.getDay(); // 0 = Sunday

  // Count real sessions per day, for heatmap intensity (not just on/off).
  const countByDay = {};
  sessionDates.forEach((d) => {
    const key = dayKey(new Date(d));
    if (!key) return; // skip unparseable dates instead of crashing
    countByDay[key] = (countByDay[key] || 0) + 1;
  });

  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  const todayDate = today.getDate();

  const intensityClass = (count) => {
    if (!count) return "";
    if (count === 1) return "cal-cell-heat-1";
    if (count === 2) return "cal-cell-heat-2";
    return "cal-cell-heat-3";
  };

  return (
    <div className="month-calendar">
      <p className="month-calendar-title">{monthName}</p>
      <div className="month-calendar-weekdays">
        {WEEKDAY_LABELS.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div className="month-calendar-grid">
        {cells.map((day, i) => {
          if (day === null) return <span key={i} className="cal-cell cal-cell-empty" />;
          const key = dayKey(new Date(year, month, day)) || `${year}-${month}-${day}`;
          const count = countByDay[key] || 0;
          const isToday = day === todayDate;
          return (
            <span
              key={i}
              className={`cal-cell ${intensityClass(count)}${isToday ? " cal-cell-today" : ""}`}
              title={count ? `${count} session${count > 1 ? "s" : ""}` : ""}
            >
              {day}
            </span>
          );
        })}
      </div>
    </div>
  );
}
