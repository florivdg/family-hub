import { ref, watch } from "vue";
import { loadItems, saveItems } from "@/data/itemStorage";
import { notify, celebrate } from "./ui";
export const eventIcons = ["🎒", "⚽", "🍝", "🎹", "🚗", "🎂", "📅"];

export const items = ref(loadItems());

watch(items, saveItems, { deep: true });
export const schedule = (day) =>
  items.value
    .filter((item) => item.day === day)
    .sort((a, b) => a.time.localeCompare(b.time));
export const tasks = (shopping = false) =>
  items.value.filter((item) => !item.day && !!item.shopping === shopping);

export function addItem(item) {
  items.value.unshift({ ...item, id: Date.now() });
}
export function addListItem(title, shopping) {
  const match =
    shopping &&
    tasks(true).find((i) => i.title.toLowerCase() === title.toLowerCase());
  if (match) {
    match.qty = match.done ? 1 : (match.qty || 1) + 1;
    match.done = false;
  } else addItem({ title, shopping, person: 0, qty: 1 });
}
export function moveEvent(item, day, time) {
  const previous = { day: item.day, time: item.time };
  item.day = day;
  if (time) item.time = time;
  notify("Termin verschoben", () => Object.assign(item, previous));
}
export function removeItem(item) {
  const index = items.value.indexOf(item);
  if (index < 0) return;
  items.value.splice(index, 1);
  notify("Eintrag gelöscht", () => items.value.splice(index, 0, item));
}

export function toggle(item) {
  item.done = !item.done;
  if (item.done && !item.shopping) {
    celebrate();
    notify(
      tasks().every((i) => i.done)
        ? "Alle Aufgaben geschafft! 🎉"
        : "Aufgabe erledigt ✓",
    );
  }
}
