import { seed } from "./demoItems";
export function loadItems() {
  const saved = JSON.parse(localStorage.getItem("kinly-items"));
  if (!saved) return seed;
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
    "Strawberries",
    "Whole milk",
    "Sourdough bread",
    "Eggs",
  ];
  if (!localStorage.getItem("kinly-family")) {
    for (const item of saved) if (item.person === 4) item.person = -1;
    saveItems(saved);
  }
  return saved.map((item) =>
    originals[item.id] === item.title
      ? { ...item, title: seed[item.id].title }
      : item,
  );
}

export function saveItems(items) {
  localStorage.setItem("kinly-items", JSON.stringify(items));
}
