import { computed, ref, watch } from "vue";
import { loadItems, saveItems } from "@/data/itemStorage";
import { notify, celebrate } from "./ui";
import { shift } from "@/utils/dates";
export const eventIcons = ["🎒", "⚽", "🍝", "🎹", "🚗", "🎂", "📅"];

export const googleCalendar =
  document.documentElement.dataset.calendar === "google";
export const googleEvents = ref([]);
const local = ref(loadItems());
export const items = computed(() =>
  googleCalendar
    ? [...local.value.filter((item) => !item.day), ...googleEvents.value]
    : local.value,
);

watch(local, saveItems, { deep: true });
export const schedule = (day) =>
  items.value
    .filter(
      (item) =>
        item.day === day ||
        (item.allDay &&
          item.day < day &&
          day < shift(item.day, item.duration / 1440)),
    )
    .sort((a, b) => a.time.localeCompare(b.time));
export const tasks = () => items.value.filter((item) => !item.day);

export function addItem(item) {
  local.value.unshift({ ...item, id: Date.now() });
}
export function moveEvent(item, day, time) {
  const previous = { day: item.day, time: item.time };
  item.day = day;
  if (time) item.time = time;
  notify("Termin verschoben", () => Object.assign(item, previous));
}
export function removeItem(item) {
  const index = local.value.indexOf(item);
  if (index < 0) return;
  local.value.splice(index, 1);
  notify("Eintrag gelöscht", () => local.value.splice(index, 0, item));
}

export function toggle(item) {
  item.done = !item.done;
  if (item.done) {
    celebrate();
    notify(
      tasks().every((i) => i.done)
        ? "Alle Aufgaben geschafft! 🎉"
        : "Aufgabe erledigt ✓",
    );
  }
}
