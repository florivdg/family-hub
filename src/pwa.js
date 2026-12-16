import { ref, shallowRef } from "vue";

/** @type {import("vue").ShallowRef<WindowEventMap["beforeinstallprompt"] | null>} */
export const installPrompt = shallowRef(null);
export const installed = ref(false);

export function setupPwa() {
  if (!import.meta.env.PROD) return;
  const standalone = window.matchMedia("(display-mode: standalone)");
  const syncDisplay = () => {
    installed.value = standalone.matches || !!navigator.standalone;
  };
  syncDisplay();
  standalone.addEventListener("change", syncDisplay);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt.value = event;
  });
  window.addEventListener("appinstalled", () => {
    installed.value = true;
    installPrompt.value = null;
  });
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
      console.warn("Kinly konnte die Offline-Seite nicht einrichten.");
    });
}
