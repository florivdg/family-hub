import { seed, withDemoWeek } from "./demoItems";

// Keep legacy shopping entries in storage, outside the active planner.
let archived = [];

export function loadItems() {
  const saved = JSON.parse(localStorage.getItem("kinly-items") ?? "null");
  archived = saved?.filter((item) => item.shopping) ?? [];
  if (!saved) return withDemoWeek(seed);
  const active = saved.filter((item) => !item.shopping);
  // Only translate unedited demo titles from the original prototype.
  const originals = [
    "School drop-off",
    "Soccer practice",
    "Family dinner",
    "Piano lesson",
    "Pick up groceries",
    "Sign permission slip",
    "Water the plants",
    "Walk the dog",
  ];
  // Upgrade existing demo calendars once, without re-adding deleted activities.
  const addExamples =
    !localStorage.getItem("kinly-week-seeded") &&
    active.some((item) => item.day && item.id < 4);
  const migrateFamily = !localStorage.getItem("kinly-family");
  if (migrateFamily) {
    for (const item of active) if (item.person === 4) item.person = -1;
  }
  const items = active.map((item) =>
    originals[item.id] === item.title ||
    (item.id === 4 && item.title === "Einkauf abholen")
      ? { ...item, title: seed[item.id].title }
      : item,
  );
  const result = addExamples ? withDemoWeek(items) : items;
  if (addExamples || migrateFamily) saveItems(result);
  return result;
}

export function saveItems(items) {
  localStorage.setItem("kinly-items", JSON.stringify([...items, ...archived]));
  localStorage.setItem("kinly-week-seeded", "1");
}
