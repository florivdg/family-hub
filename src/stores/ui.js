import { computed, ref, watch } from "vue";

const system = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
const activeDark = ref(document.documentElement.dataset.theme === "dark");
function followDevice() {
  if (system) activeDark.value = system.matches;
}
function hasThemePreference() {
  try {
    return !!localStorage.getItem("kinly-theme");
  } catch {
    return false;
  }
}
if (!hasThemePreference()) {
  followDevice();
  system?.addEventListener("change", followDevice);
}
export const dark = computed({
  get: () => activeDark.value,
  set(value) {
    system?.removeEventListener("change", followDevice);
    activeDark.value = value;
    try {
      localStorage.setItem("kinly-theme", value ? "dark" : "light");
    } catch {
      /* Keep the choice for this page when storage is disabled. */
    }
  },
});
watch(activeDark, (value) => {
  document.documentElement.dataset.theme = value ? "dark" : "light";
  const theme = document.querySelector('meta[name="theme-color"]');
  theme?.setAttribute("content", value ? "#14121b" : "#ffffff");
});

/** @type {import("vue").Ref<{message:string,undo?:()=>void}|null>} */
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
