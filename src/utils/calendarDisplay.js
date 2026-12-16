export const eventIcons = ["🎒", "⚽", "🍝", "🎹", "🚗", "🎂", "📅"];

const colors = [
  "#9a70e4",
  "#4791c8",
  "#db799d",
  "#4dae92",
  "#de9141",
  "#7587db",
];
export const personColor = (p) =>
  p === -1 ? "var(--accent)" : colors[p % colors.length];

const dateLabel = (day) =>
  new Date(day + "T12:00").toLocaleDateString("de-DE", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const clock = (t) => `${t} Uhr`;
export { dateLabel, clock };
