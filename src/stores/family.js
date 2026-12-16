import { serverMode as shared } from "@/config";
import { reactive, watch } from "vue";
const defaults = ["Jamie", "Alex", "Mia", "Leo"];
/** @type {string[]} */
export const roles = reactive([]);
const saved = shared ? null : JSON.parse(localStorage.getItem("kinly-family") ?? "null");
/** @type {string[]} */
export const family = reactive(shared ? ["", "", "", ""] : (saved ?? defaults));
if (!shared)
  watch(family, (value) => localStorage.setItem("kinly-family", JSON.stringify(value)));
export function addMember(name) {
  family.push(name.trim());
}
export function renameMember(index, name) {
  family[index] = name.trim() || family[index];
  return family[index];
}
