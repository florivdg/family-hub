import { ref, watch, onScopeDispose } from "vue";
import { googleEvents } from "@/stores/items";
import { calendarPending } from "./useGoogleCalendar";

const expiry = 15 * 60_000;
const returnAfter = 3 * 60_000;

function wallState(today, offset) {
  const wallError = ref("");
  const stale = ref(false);

  let lastSuccess;
  let expires;

  function clear() {
    clearTimeout(expires);
    lastSuccess = undefined;
    stale.value = false;
    googleEvents.value = [];
  }
  function offline() {
    if (!lastSuccess || Date.now() - lastSuccess >= expiry) {
      clear();
      wallError.value = "Keine Verbindung · Erneut laden";
      return;
    }
    const time = new Date(lastSuccess).toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
    });
    stale.value = true;
    wallError.value = "Offline · Stand " + time + " · Erneut laden";
  }
  function show(data) {
    const events = data.events.map((event, id) => ({ ...event, id }));
    if (today.value !== data.today && offset.value) {
      today.value = data.today;
      offset.value = 0;
      return;
    }
    today.value = data.today;
    googleEvents.value = events;
    stale.value = false;
    wallError.value = "";
    lastSuccess = Date.now();
    clearTimeout(expires);
    expires = setTimeout(offline, expiry);
  }
  return { show, offline, wallError, stale, clear };
}
export function useWallWeek(token, today, offset) {
  const { show, offline, wallError, stale, clear } = wallState(today, offset);
  let active;
  let changed = Date.now();
  function awayTooLong() {
    return offset.value && Date.now() - changed >= returnAfter;
  }
  async function loadWall() {
    if (awayTooLong()) {
      offset.value = 0;
      return;
    }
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
      if ([401, 403].includes(response.status)) {
        clear();
        wallError.value = "Der Link ist ungültig oder gesperrt.";
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (active !== controller) return;
      show(data);
    } catch {
      if (active === controller) offline();
    } finally {
      clearTimeout(timeout);
      if (active === controller) calendarPending.value = false;
    }
  }
  watch(
    offset,
    () => {
      changed = Date.now();
      clear();
      wallError.value = "";
      calendarPending.value = true;
      void loadWall();
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    active?.abort();
    active = undefined;
    clear();
  });
  return { wallError, stale, loadWall };
}
