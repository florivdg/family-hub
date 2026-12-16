import { createApp } from "vue";
import { createPinia } from "pinia";
import { PiniaColada } from "@pinia/colada";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "@/assets/styles/main.css";
import { currentParent, AUTH_CHANGE_KEY } from "@/stores/session";

function reload() {
  document.getElementById("root").replaceChildren();
  location.reload();
}

async function identity() {
  const response = await fetch("/api/me", { cache: "no-store" });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error();
  return response.json();
}

async function start() {
  if (document.documentElement.dataset.calendar) {
    const token =
      location.pathname === "/kinder"
        ? new URLSearchParams(location.hash.slice(1)).get("token")
        : null;
    window.addEventListener("hashchange", () => {
      if (token !== null || location.pathname === "/kinder") reload();
    });
    if (token !== null) {
      const { default: Week } = await import("./views/KidsWeekView.vue");
      document.title = "Kinly · Unsere Woche";
      createApp(Week, { wallToken: token }).mount("#root");
      return;
    }
    window.addEventListener("storage", (e) => {
      if (e.key === AUTH_CHANGE_KEY) reload();
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) reload();
    });
    currentParent.value = await identity();
    if (!currentParent.value) {
      const { default: Login } = await import("./views/LoginView.vue");
      createApp(Login).mount("#root");
      return;
    }
    const check = async () => {
      if (document.hidden) return;
      try {
        const user = await identity();
        if (!user || user.id !== currentParent.value?.id) reload();
      } catch {
        /* Try again after reconnecting. */
      }
    };
    document.addEventListener("visibilitychange", check);
    setInterval(check, 60000);
  }
  const [{ default: App }, { default: router }] = await Promise.all([
    import("./App.vue"),
    import("./router"),
  ]);
  createApp(App).use(createPinia()).use(PiniaColada).use(router).mount("#root");
}
start().catch(() => {
  const retry = document.createElement("button");
  retry.className = "pill primary";
  retry.textContent = "Kinly nicht erreichbar · Erneut laden";
  retry.onclick = reload;
  document.getElementById("root").replaceChildren(retry);
});
