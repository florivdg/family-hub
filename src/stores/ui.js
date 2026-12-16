import { ref, watch } from "vue";
export const dark = ref(document.documentElement.dataset.theme === "dark");
watch(dark, (value) => {
  document.documentElement.dataset.theme = value ? "dark" : "light";
  localStorage.setItem("kinly-theme", document.documentElement.dataset.theme);
});

export const notice = ref(null);
let timer;
export function notify(message, undo) {
  clearTimeout(timer);
  notice.value = { message, undo };
  timer = setTimeout(() => (notice.value = null), 5500);
}

export const happy = ref(false);

let celebration;
export function celebrate() {
  clearTimeout(celebration);
  happy.value = true;
  celebration = setTimeout(() => (happy.value = false), 950);
}
