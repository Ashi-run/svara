function dayKey(d) {
  return d.toISOString().slice(0, 10);
}

export default function StreakCalendar({ sessionDates }) {
  const days = [];
  const today = new Date();
  for (let i = 27; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    days.push(d);
  }

  const practicedDays = new Set(sessionDates.map((d) => dayKey(new Date(d))));

  return (
    <div className="streak-calendar">
      {days.map((d, i) => {
        const key = dayKey(d);
        const practiced = practicedDays.has(key);
        const isToday = i === days.length - 1;
        return (
          <span
            key={key}
            className={`streak-calendar-cell${practiced ? " streak-calendar-cell-active" : ""}${
              isToday ? " streak-calendar-cell-today" : ""
            }`}
            title={d.toLocaleDateString()}
          />
        );
      })}
    </div>
  );
}
