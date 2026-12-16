const dayKey = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
function shift(day, n) {
  const d = new Date(day + "T12:00");
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
const today = dayKey(new Date());
const dateLabel = (day) =>
  new Date(day + "T12:00").toLocaleDateString("de-DE", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const clock = (t) => `${t} Uhr`;
export { dayKey, shift, today, dateLabel, clock };
