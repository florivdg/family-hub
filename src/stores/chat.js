import { ref } from "vue";
import { dateLabel, shift, today } from "@/utils/dates";
import { tasks, schedule } from "./items";
export const messages = ref([]);
export const text = ref("");
export function send(q, context = today) {
  if (!q.trim()) return;
  const when = /\bmorgen\b/i.test(q)
    ? shift(today, 1)
    : /heute/i.test(q)
      ? today
      : context;
  const shopping = /einkauf|einkäuf|kaufen|besorgen/i.test(q);

  const pending = tasks(shopping).filter((i) => !i.done);
  const list = schedule(when);
  let reply = {
    body: list.length
      ? `Eure Termine für ${dateLabel(when)}`
      : "Für diesen Tag ist noch nichts geplant.",
    entries: list,
    to: { path: "/kalender", query: { datum: when } },
    label: "Zum Kalender",
  };
  if (shopping || /to.?do|aufgabe|erledigen|zu tun|offen/i.test(q))
    reply = {
      body: pending.length
        ? shopping
          ? "Das fehlt noch im Einkauf:"
          : "Diese Aufgaben sind noch offen:"
        : "Alles erledigt!",
      entries: pending,
      to: shopping ? "/einkauf" : "/aufgaben",
      label: shopping ? "Zur Einkaufsliste" : "Alle Aufgaben",
    };
  else if (/essen|koch|rezept|gericht/i.test(q))
    reply = {
      body: "Wie wär’s mit Tacos? Stellt warme Tortillas, Bohnen, geriebenen Käse, Avocado und Salsa auf den Tisch. Dann kann jeder seinen Taco selbst füllen.",
      to: "/einkauf",
      label: "Zur Einkaufsliste",
    };
  else if (!/heute|plan|kalender|termin|morgen|steht an|tagesablauf/i.test(q))
    reply = {
      body: "Frag mich nach euren Terminen für heute oder morgen, offenen Aufgaben, der Einkaufsliste oder einer Idee fürs Abendessen.",
    };

  messages.value.push({ body: q, mine: true }, reply);
  text.value = "";
}
