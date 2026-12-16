import { today, shift } from "@/utils/dates";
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
  { title: "Einkauf abholen", person: 0 },
  { title: "Elternbrief unterschreiben", person: 1 },
  { title: "Pflanzen gießen", person: 2 },
  { title: "Gassi gehen", person: 3, done: true },
  ...["Erdbeeren", "Vollmilch", "Sauerteigbrot", "Eier"].map((title) => ({
    title,
    shopping: true,
    person: 0,
  })),
].map((item, id) => ({ ...item, id }));

export { seed };
