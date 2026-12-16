import { ref, watch, onScopeDispose } from "vue";
import { googleEvents } from "@/stores/items";
import { calendarPending } from "./useGoogleCalendar";
export function useWallWeek(token, today, offset) {
  const wallError = ref("");
  let active;
  async function loadWall() {
    active?.abort();
    const controller = (active = new AbortController());
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/wall/week?offset=" + offset.value, {
        credentials: "omit",
        cache: "no-store",
        signal: controller.signal,
        headers: { Authorization: "Bearer " + token },
      });
      if (active !== controller) return;
      if (response.status === 401) {
        googleEvents.value = [];
        wallError.value = "Der Link ist ungültig oder gesperrt.";
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (active !== controller) return;
      if (today.value !== data.today) offset.value = 0;
      today.value = data.today;
      googleEvents.value = data.events.map((event, id) => ({ ...event, id }));
      wallError.value = "";
    } catch {
      if (active === controller) {
        googleEvents.value = [];
        wallError.value = "Keine Verbindung · Erneut laden";
      }
    } finally {
      clearTimeout(timeout);
      if (active === controller) calendarPending.value = false;
    }
  }
  watch(
    offset,
    () => {
      calendarPending.value = true;
      googleEvents.value = [];
      loadWall();
    },
    { immediate: true },
  );

  onScopeDispose(() => active?.abort());
  return { wallError, loadWall };
}
