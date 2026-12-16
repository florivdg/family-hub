import { computed, onScopeDispose, ref, watch } from "vue";
import { useMutation, useQuery, useQueryCache } from "@pinia/colada";
import {
  activeThread,
  busy,
  messages as demoMessages,
  newThread,
  pipLive,
  pipRequest,
  send as demoSend,
  text,
} from "@/stores/chat";
import { currentParent } from "@/stores/session";
import { notify } from "@/stores/ui";

const POLL = 1500;
const errorText = (error) =>
  error instanceof Error ? error.message : "Pip ist gerade nicht erreichbar.";

function demoChat() {
  return {
    live: false,
    enabled: computed(() => true),
    messages: demoMessages,
    threads: computed(() => []),
    thread: computed(() => null),
    loading: computed(() => false),
    error: computed(() => null),
    thinking: computed(() => false),
    sending: computed(() => false),
    more: computed(() => false),
    loadingOlder: computed(() => false),
    send: (q, day) => (demoSend(q, day), true),
    decide: async () => false,
    deciding: computed(() => false),
    retry: () => {},
    newChat: () => {
      demoMessages.value = [];
    },
    open: () => {},
    loadOlder: async () => {},
  };
}
function useThreads() {
  const cache = useQueryCache();
  const parent = computed(() => currentParent.value?.id ?? null);
  const thread = computed(() => (parent.value ? activeThread(parent.value).value : null));
  const listKey = () => ["pip", parent.value, "threads"];
  const threadKey = (id = thread.value) => ["pip", parent.value, "thread", id];

  const list = useQuery({
    key: listKey,
    query: ({ signal }) => pipRequest("", { signal }),
    enabled: () => !!parent.value,
    staleTime: 5000,
  });
  const query = useQuery({
    key: () => threadKey(),
    query: ({ signal }) =>
      pipRequest("/threads/" + encodeURIComponent(thread.value), { signal }),
    enabled: () => !!parent.value && !!thread.value,
    staleTime: 5000,
  });

  const latest = computed(() =>
    query.data.value?.id === thread.value ? query.data.value : null,
  );
  return { cache, parent, thread, listKey, threadKey, list, query, latest };
}
// As new turns arrive, the last-50 response drops the earliest turns.
// Keep the boundary continuous when older pages are already open.
function keepDisplaced(older, page, previous) {
  if (
    !page ||
    previous?.id !== page.id ||
    older.thread !== page.id ||
    !page.messages.length
  )
    return;
  const displaced = previous.messages.findIndex((m) => m.id === page.messages[0].id);
  if (displaced > 0) older.messages.push(...previous.messages.slice(0, displaced));
}
function useHistory({ thread, latest }) {
  // Older pages of the open thread, loaded on demand.
  /** @type {import("vue").Ref<{thread:string|null, messages: Array<{id:string, proposal?:{state:string}}>, more:boolean|null, cursor:number|null}>} */
  const older = ref({ thread: null, messages: [], more: null, cursor: null });
  const loadingOlder = ref(false);
  watch(thread, () => {
    older.value = { thread: null, messages: [], more: null, cursor: null };
  });
  watch(latest, (page, previous) => keepDisplaced(older.value, page, previous));
  const messages = computed(() => [
    ...(older.value.thread === thread.value ? older.value.messages : []),
    ...(latest.value?.messages ?? []),
  ]);
  const olderCursor = computed(() =>
    older.value.thread === thread.value ? older.value.cursor : latest.value?.cursor,
  );
  const more = computed(() =>
    older.value.thread === thread.value && older.value.more !== null
      ? older.value.more
      : !!latest.value?.more,
  );
  return {
    messages,
    updateOlder(id, state) {
      const match = older.value.messages.find((m) => m.id === id);
      if (match?.proposal) match.proposal.state = state;
    },
    more,
    loadingOlder,
    async loadOlder() {
      const id = thread.value;
      const cursor = olderCursor.value;
      if (!id || !more.value || cursor == null || loadingOlder.value) return;
      loadingOlder.value = true;
      try {
        const page = await pipRequest(
          "/threads/" + encodeURIComponent(id) + "?before=" + cursor,
        );
        if (thread.value !== id) return;
        older.value = {
          thread: id,
          messages: [
            ...page.messages,
            ...(older.value.thread === id ? older.value.messages : []),
          ],
          more: page.more,
          cursor: page.cursor,
        };
      } catch (error) {
        notify(errorText(error));
      } finally {
        loadingOlder.value = false;
      }
    },
  };
}
function usePolling({ thread, query, cache, listKey }, thinking) {
  let timer;
  let disposed = false;
  const stop = () => clearTimeout(timer);
  function tick() {
    stop();
    if (disposed) return;
    timer = setTimeout(
      async () => {
        // Skip hidden tabs; the focus refetch catches up when they return.
        if (!document.hidden && thread.value) await query.refetch().catch(() => {});
        tick();
      },
      thinking.value ? POLL : 30000,
    );
  }
  watch(
    thinking,
    (now, before) => {
      tick();
      if (before && !now) void cache.invalidateQueries({ key: listKey() });
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    disposed = true;
    stop();
  });
}
function useSend({ cache, threadKey, listKey }) {
  return useMutation({
    /** @param {{ message:string, day:string, id:string, thread:string }} input */
    mutation: ({ message, day, id, thread }) =>
      pipRequest("", {
        method: "POST",
        body: JSON.stringify({ message, day, id, thread }),
      }),
    onMutate({ message, id, thread }) {
      const key = threadKey(thread);
      cache.cancelQueries({ key });
      cache.setQueryData(key, (old) => ({
        ...old,
        id: thread,
        title: old?.title || message.slice(0, 60),
        more: old?.more ?? false,
        cursor: old?.cursor ?? null,
        messages: [
          ...(old?.messages ?? []),
          { id, mine: true, body: message, status: "pending" },
        ],
      }));
      return { key };
    },
    onError(error, { message, id }, context) {
      if (context?.key)
        cache.setQueryData(context.key, (old) =>
          old ? { ...old, messages: old.messages.filter((m) => m.id !== id) } : old,
        );
      if (!text.value) text.value = message;
      notify(errorText(error));
    },
    onSettled(_, __, ___, context) {
      if (context?.key) void cache.invalidateQueries({ key: context.key });
      void cache.invalidateQueries({ key: listKey() });
    },
  });
}
function useDecision({ cache, threadKey }, { messages, updateOlder }) {
  // Once Pip has finished applying a change, refresh the calendar again so
  // the new state is visible without a reload.
  watch(
    () =>
      messages.value
        .filter((m) => m.proposal?.state === "confirmed")
        .map((m) => m.id)
        .join(),
    (now, before) => {
      if (before !== undefined && now !== before)
        void cache.invalidateQueries({ key: ["events"] });
    },
  );

  return useMutation({
    /** @param {{ id:string, confirm:boolean }} input */
    mutation: ({ id, confirm }) =>
      pipRequest("/" + encodeURIComponent(id) + "/decision", {
        method: "POST",
        body: JSON.stringify({ confirm }),
      }),
    onMutate({ id, confirm }) {
      const key = threadKey();
      cache.setQueryData(
        key,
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
      return { key };
    },
    onSuccess(_, { id, confirm }) {
      updateOlder(id, confirm ? "confirmed" : "cancelled");
      if (confirm) {
        void cache.invalidateQueries({ key: ["events"] });
        void cache.invalidateQueries({ key: ["household"] });
      }
      notify(confirm ? "Änderung übernommen" : "Vorschlag verworfen");
    },
    onError: (error) => notify(error.message),
    onSettled(_, __, ___, context) {
      if (context?.key) void cache.invalidateQueries({ key: context.key });
    },
  });
}
function useThreadManagement({ cache, parent, thread, listKey, threadKey }) {
  const changing = ref(false);
  function syncThread(owner, id, saved) {
    const key = threadKey(id);
    cache.cancelQueries({ key });
    cache.cancelQueries({ key: listKey() });
    cache.setQueryData(
      listKey(),
      (old) =>
        old && {
          ...old,
          threads: saved
            ? old.threads.map((item) => (item.id === id ? { ...item, ...saved } : item))
            : old.threads.filter((item) => item.id !== id),
        },
    );
    if (saved) {
      cache.setQueryData(key, (old) => old && { ...old, title: saved.title });
    } else {
      if (thread.value === id) {
        newThread(owner);
        text.value = "";
      }
      // Other mounted consumers can still hold this entry until the next render.
      cache.setQueryData(key, { id, title: "", messages: [], more: false, cursor: null });
    }
    void cache.invalidateQueries({ key: listKey() });
  }
  async function change(id, method, title) {
    const owner = parent.value;
    if (!owner || thread.value !== id || changing.value) return false;
    changing.value = true;
    try {
      const saved = await pipRequest("/threads/" + encodeURIComponent(id), {
        method,
        body: method === "PATCH" ? JSON.stringify({ title }) : undefined,
      });
      if (parent.value !== owner) return false;
      syncThread(owner, id, saved);
      notify(saved ? "Chat umbenannt" : "Chat gelöscht");
      return true;
    } catch (error) {
      notify(errorText(error));
      return false;
    } finally {
      changing.value = false;
    }
  }
  return {
    changing,
    rename: (id, title) => change(id, "PATCH", title.trim()),
    remove: (id) => change(id, "DELETE"),
  };
}
function chatActions({ parent, thread, list }, thinking, write, decision) {
  function select(id) {
    if (!parent.value || write.isLoading.value) return false;
    activeThread(parent.value).value = id;
    return true;
  }

  return {
    send(q, day) {
      const message = q.trim();
      if (!parent.value || !thread.value) return false;
      if (!message || write.isLoading.value || thinking.value) return false;
      if (list.data.value?.enabled === false) return false;
      text.value = "";
      write.mutate({
        message,
        day,
        id: crypto.randomUUID(),
        thread: thread.value,
      });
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
    newChat() {
      if (!parent.value || write.isLoading.value) return false;
      newThread(parent.value);
      text.value = "";
      return true;
    },
    open: select,
  };
}
// Each parent has private Pip threads. Every cache key carries the parent id
// so nothing cached for one account is ever shown to another.
export function usePip() {
  if (!pipLive) return demoChat();
  const scope = useThreads();
  const { parent, thread, list, query, latest } = scope;
  const history = useHistory(scope);
  const thinking = computed(() => busy(latest.value?.messages ?? []));
  usePolling(scope, thinking);
  const write = useSend(scope);
  const decision = useDecision(scope, history);
  return {
    live: true,
    enabled: computed(() => !!parent.value && !!list.data.value?.enabled),
    threads: computed(() => list.data.value?.threads ?? []),
    thread,
    ...history,
    loading: computed(
      () => !!parent.value && (list.isPending.value || query.isPending.value),
    ),
    error: computed(() => query.error.value ?? list.error.value),
    thinking,
    sending: computed(() => write.isLoading.value),
    retry: () => {
      void list.refetch();
      if (thread.value) void query.refetch();
    },
    ...chatActions(scope, thinking, write, decision),
    ...useThreadManagement(scope),
  };
}
