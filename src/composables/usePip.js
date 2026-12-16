import { computed, onScopeDispose, watch } from "vue";
import { useMutation, useQuery, useQueryCache } from "@pinia/colada";
import {
  busy,
  messages as demoMessages,
  pipLive,
  pipRequest,
  send as demoSend,
  text,
} from "@/stores/chat";
import { notify } from "@/stores/ui";

const KEY = ["pip"];
const POLL = 1500;

// The household shares one conversation. Every component that shows or writes
// to it uses this composable so the cache entry stays the single source.
export function usePip() {
  if (!pipLive)
    return {
      live: false,
      enabled: computed(() => true),
      messages: demoMessages,
      loading: computed(() => false),
      error: computed(() => null),
      thinking: computed(() => false),
      sending: computed(() => false),
      send: (q, day) => (demoSend(q, day), true),
      decide: async () => false,
      deciding: computed(() => false),
      retry: () => {},
    };

  const cache = useQueryCache();
  const query = useQuery({
    key: KEY,
    query: ({ signal }) => pipRequest("", { signal }),
    staleTime: 5000,
  });
  const list = computed(() => query.data.value?.messages ?? []);
  const thinking = computed(() => busy(list.value));

  let timer;
  let disposed = false;
  const stop = () => clearTimeout(timer);
  function tick() {
    stop();
    if (disposed) return;
    timer = setTimeout(
      async () => {
        // Skip hidden tabs; the focus refetch catches up when they return.
        if (!document.hidden) await query.refetch().catch(() => {});
        tick();
      },
      thinking.value ? POLL : 30000,
    );
  }
  watch(thinking, tick, { immediate: true });
  onScopeDispose(() => {
    disposed = true;
    stop();
  });

  const write = useMutation({
    mutation: ({ message, day, id }) =>
      pipRequest("", {
        method: "POST",
        body: JSON.stringify({ message, day, id }),
      }),
    onMutate({ message, id }) {
      cache.cancelQueries({ key: KEY });
      cache.setQueryData(KEY, (old) => ({
        enabled: old?.enabled ?? true,
        messages: [
          ...(old?.messages ?? []),
          { id, mine: true, body: message, status: "pending" },
        ],
      }));
    },
    onError(error, { message, id }) {
      cache.setQueryData(KEY, (old) =>
        old
          ? { ...old, messages: old.messages.filter((m) => m.id !== id) }
          : old,
      );
      if (!text.value) text.value = message;
      notify(error.message);
    },
    onSettled: () => cache.invalidateQueries({ key: KEY }),
  });

  const decision = useMutation({
    mutation: ({ id, confirm }) =>
      pipRequest("/" + encodeURIComponent(id) + "/decision", {
        method: "POST",
        body: JSON.stringify({ confirm }),
      }),
    onMutate({ id, confirm }) {
      cache.setQueryData(
        KEY,
        (old) =>
          old && {
            ...old,
            messages: old.messages.map((m) =>
              m.id === id && m.proposal
                ? {
                    ...m,
                    proposal: {
                      ...m.proposal,
                      state: confirm ? "applying" : "cancelled",
                    },
                  }
                : m,
            ),
          },
      );
    },
    onSuccess(_, { confirm }) {
      if (confirm) {
        cache.invalidateQueries({ key: ["events"] });
        cache.invalidateQueries({ key: ["household"] });
      }
      notify(confirm ? "Änderung übernommen" : "Vorschlag verworfen");
    },
    onError: (error) => notify(error.message),
    onSettled: () => cache.invalidateQueries({ key: KEY }),
  });

  // Once Pip has finished applying a change, refresh the calendar again so
  // the new state is visible without a reload.
  watch(
    () =>
      list.value
        .filter((m) => m.proposal?.state === "confirmed")
        .map((m) => m.id)
        .join(),
    (now, before) => {
      if (before !== undefined && now !== before)
        cache.invalidateQueries({ key: ["events"] });
    },
  );

  return {
    live: true,
    enabled: computed(() => !!query.data.value?.enabled),
    messages: list,
    loading: computed(() => query.isPending.value),
    error: computed(() => query.error.value),
    thinking,
    sending: computed(() => write.isLoading.value),
    send(q, day) {
      const message = q.trim();
      if (!message || write.isLoading.value || thinking.value) return false;
      if (query.data.value?.enabled === false) return false;
      text.value = "";
      write.mutate({ message, day, id: crypto.randomUUID() });
      return true;
    },
    async decide(id, confirm) {
      if (decision.isLoading.value) return false;
      try {
        await decision.mutateAsync({ id, confirm });
        return true;
      } catch {
        return false;
      }
    },
    deciding: computed(() => decision.isLoading.value),
    retry: () => query.refetch(),
  };
}
