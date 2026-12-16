import { computed, onUnmounted, ref, watchEffect } from "vue";
import { useMutation, useQuery, useQueryCache } from "@pinia/colada";
import { useRoute } from "vue-router";
import { useDay } from "./useDay";
import { today } from "@/stores/clock";
import { family } from "@/stores/family";
import { serverMode } from "@/config";
import { googleEvents } from "@/stores/items";
import { notify } from "@/stores/ui";

/** @type {import("vue").Ref<string|null>} */
export const kidsWeek = ref(null);
export const calendarPending = ref(false);
export const calendarError = ref(false);

async function request(path, options) {
  const response = await fetch("/api/events" + path, options).catch(() => {
    throw new Error(
      options?.method
        ? "Verbindung unterbrochen. Bitte vor einem neuen Versuch den Kalender prüfen."
        : "Der Kalender ist nicht erreichbar.",
    );
  });
  if (!response.ok) {
    if (response.status === 429)
      throw new Error("Viele Kalenderanfragen. Bitte in einer Minute erneut versuchen.");
    if ([404, 410, 412].includes(response.status))
      throw new Error("Termin wurde geändert oder gelöscht. Bitte erneut öffnen.");
    if (response.status === 400)
      throw new Error("Bitte Datum, Uhrzeit und Dauer prüfen.");
    throw new Error("Der Kalender ist nicht erreichbar.");
  }
  if (response.status !== 204) return response.json();
}

// Load only the displayed month and its boundary weeks. Keep today's events
// available to the header when browsing another month.
export function useGoogleCalendar() {
  const route = useRoute();
  const { day } = useDay();

  const active = computed(() =>
    route.meta.standalone ? (kidsWeek.value ?? today.value) : day.value,
  );
  function month(anchor) {
    const first = computed(() => anchor.value.slice(0, 7) + "-01");
    return useQuery({
      key: () => ["events", first.value],
      query: ({ signal, entry }) =>
        request(
          "?day=" + (typeof entry.key[1] === "string" ? entry.key[1] : first.value),
          { signal },
        ),
      staleTime: 30000,
    });
  }
  const visible = month(active);
  const current = month(today);
  watchEffect(() => {
    calendarPending.value = visible.isPending.value;
    calendarError.value = !!visible.error.value;
    const entries = new Map();
    for (const event of [...(current.data.value ?? []), ...(visible.data.value ?? [])])
      entries.set(event.id, family[event.person] ? event : { ...event, person: -1 });
    googleEvents.value = [...entries.values()];
  });
  const timer = setInterval(() => {
    if (!document.hidden) {
      void visible.refresh();
      void current.refresh();
    }
  }, 60000);
  onUnmounted(() => clearInterval(timer));
  return visible.refetch;
}

export function useEventDraft(id) {
  const { data, isPending, error } = useQuery({
    key: ["events", "detail", id],
    query: ({ signal }) => request("/" + encodeURIComponent(id), { signal }),
    gcTime: 0,
  });
  const draft = ref(null);
  // Background refreshes must never replace unsaved changes or the original ETag.
  watchEffect(() => {
    if (data.value && !draft.value) {
      const event = data.value;
      draft.value = {
        ...event,
        person: family[event.person] ? event.person : -1,
      };
    }
  });
  return { draft, isPending, error };
}

export function useEventWrite() {
  const cache = useQueryCache();
  const { mutateAsync, isLoading } = useMutation({
    /** @param {{event:{id?:string,etag?:string},remove:boolean}} change */
    mutation: ({ event, remove }) =>
      request(event.id ? "/" + encodeURIComponent(event.id) : "", {
        method: remove ? "DELETE" : event.id ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Kinly": "calendar",
          ...(event.etag && { "If-Match": event.etag }),
        },
        body: remove ? undefined : JSON.stringify(event),
      }),
    onSettled: () =>
      cache.invalidateQueries({
        key: ["events"],
        predicate: (entry) => entry.key[1] !== "detail",
      }),
  });
  async function write(event, remove = false) {
    if (isLoading.value || !serverMode) return false;
    try {
      await mutateAsync({ event, remove });
      notify(
        remove ? "Termin gelöscht" : event.id ? "Termin gespeichert" : "Termin erstellt",
      );
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Speichern fehlgeschlagen.");
      return false;
    }
  }
  return { write, isLoading };
}
