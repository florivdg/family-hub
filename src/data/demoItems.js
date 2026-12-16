import { dayKey, shift, monday } from "@/utils/dates";
const today = dayKey(new Date());
const seed = [
  {
    title: "Kinder zur Schule bringen",
    emoji: "🎒",
    time: "08:15",
    person: 1,
    day: today,
  },
  {
    title: "Fußballtraining",
    emoji: "⚽",
    time: "15:30",
    person: 3,
    day: today,
  },
  {
    title: "Familienessen",
    emoji: "🍝",
    time: "18:30",
    person: -1,
    day: today,
  },
  {
    title: "Klavierunterricht",
    emoji: "🎹",
    time: "16:00",
    person: 2,
    day: shift(today, 1),
  },
  { title: "Wäsche aufhängen", person: 0 },
  { title: "Elternbrief unterschreiben", person: 1 },
  { title: "Pflanzen gießen", person: 2 },
  { title: "Gassi gehen", person: 3, done: true },
].map((item, id) => ({ ...item, id }));

// Keep the original demo IDs stable for saved calendars and links.
const start = monday(today);
const examples = [
  [-6, "15:00", "🧸", "Spielen", 3],
  [-3, "16:00", "🍦", "Eis essen", -1],
  [-1, "10:00", "🚲", "Radtour", -1],
  [0, "10:00", "🎨", "Malen", 2],
  [0, "15:00", "🛝", "Spielplatz", 3],
  [1, "14:30", "🤿", "Schwimmen", 3],
  [1, "18:00", "📚", "Vorlesen", -1],
  [2, "11:00", "🪁", "Drachen", -1],
  [2, "15:00", "🍦", "Eis essen", 2],
  [3, "10:30", "🐴", "Reiten", 2],
  [3, "15:00", "🧸", "Spielen", 3],
  [4, "08:00", "🎒", "Kita", 3],
  [4, "17:00", "🍕", "Pizza", -1],
  [4, "18:30", "🍿", "Filmabend", -1],
  [5, "10:00", "🦒", "Zoo", -1],
  [5, "15:00", "🎂", "Geburtstag", 2],
  [6, "09:00", "🥞", "Pancakes", -1],
  [6, "14:00", "🚗", "Oma & Opa", -1],
  [7, "15:30", "🪁", "Drachen", -1],
  [10, "16:00", "🎹", "Klavier", 2],
  [12, "10:00", "🚲", "Radtour", -1],
].map(([offset, time, emoji, title, person], index) => ({
  id: 100 + index,
  day: shift(start, offset),
  time,
  emoji,
  title,
  person,
}));

function withDemoWeek(items) {
  const result = [...items];
  for (const event of examples) {
    const planned = result.filter((item) => item.day === event.day);
    if (planned.length < 3) result.push(event);
  }
  return result;
}

export { seed, withDemoWeek };
