import { computed, ref, watch } from "vue";
import { loadItems, saveItems } from "@/data/itemStorage";
import { notify, celebrate } from "./ui";
import { shift } from "@/utils/dates";
import { serverMode } from "@/config";
/** @typedef {{id:string|number, title:string, person:number, done:boolean, version?:number, due?:string, notes?:string}} Task */
/** @type {import("vue").Ref<Array<{id:string|number,day:string,title:string,person:number,time:string,duration:number,allDay?:boolean}>>} */
export const googleEvents = ref([]);
// With the shared backend, tasks live on the server; useHousehold() fills
// sharedTasks and registers the write hooks used below.
/** @type {import("vue").Ref<Task[]>} */
export const sharedTasks = ref([]);
/** @type {Record<"create"|"remove", ((item: Task) => void) | null>} */
export const household = { create: null, remove: null };
const local = ref(serverMode ? [] : loadItems());
export const items = computed(() =>
  serverMode ? [...sharedTasks.value, ...googleEvents.value] : local.value,
);

watch(local, saveItems, { deep: true });
export const schedule = (day) =>
  items.value
    .filter(
      (item) =>
        item.day === day ||
        (item.allDay && item.day < day && day < shift(item.day, item.duration / 1440)),
    )
    .sort((a, b) => a.time.localeCompare(b.time));
export const tasks = () => items.value.filter((item) => !item.day);

export function addItem(item) {
  if (serverMode && !item.day) return household.create?.(item);
  local.value.unshift({ ...item, id: Date.now() });
  notify(item.day ? "Termin erstellt" : "Aufgabe hinzugefügt");
}
export function moveEvent(item, day, time) {
  const previous = { day: item.day, time: item.time };
  item.day = day;
  if (time) item.time = time;
  notify("Termin verschoben", () => Object.assign(item, previous));
}
export function removeItem(item) {
  if (serverMode && !item.day) return household.remove?.(item);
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
      tasks().every((i) => i.done) ? "Alle Aufgaben geschafft! 🎉" : "Aufgabe erledigt ✓",
    );
  }
}
