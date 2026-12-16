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
function monday(d) {
  return shift(d, -((new Date(d + "T12:00").getDay() + 6) % 7));
}
const today = dayKey(new Date());
const dateLabel = (day) =>
  new Date(day + "T12:00").toLocaleDateString("de-DE", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const clock = (t) => `${t} Uhr`;
export { dayKey, shift, monday, today, dateLabel, clock };
