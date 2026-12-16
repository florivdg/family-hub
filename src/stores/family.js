import { reactive, watch } from "vue";
const defaults = ["Jamie", "Alex", "Mia", "Leo"];
export const roles = reactive([]);
const shared = ["google", "local"].includes(
  document.documentElement.dataset.calendar,
);
const saved = shared ? null : JSON.parse(localStorage.getItem("kinly-family"));
export const family = reactive(shared ? ["", "", "", ""] : (saved ?? defaults));
if (!shared)
  watch(family, (value) =>
    localStorage.setItem("kinly-family", JSON.stringify(value)),
  );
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

export function addMember(name) {
  family.push(name.trim());
}
export function renameMember(index, name) {
  family[index] = name.trim() || family[index];
  return family[index];
}
