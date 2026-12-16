import { onUnmounted, watch, ref } from "vue";
import { useRouter } from "vue-router";
import { useMutation, useQuery, useQueryCache } from "@pinia/colada";
import { family, roles } from "@/stores/family";
import { household, sharedTasks } from "@/stores/items";
import { currentParent } from "@/stores/session";
import { notify } from "@/stores/ui";

// Shared tasks and family members, stored by the Bun server. Components keep
// editing plain reactive objects; this composable diffs them against the last
// server state and sends versioned writes, so a stale device never overwrites
// a newer change (the server answers 412 and we reload).

const fields = ["title", "person", "done", "due", "notes"];
const normalize = {
  title: (value) => String(value ?? "").trim(),
  person: (value) => Number(value ?? -1),
  done: (value) => !!value,
  due: (value) => value || null,
  notes: (value) => value ?? "",
};

class Conflict extends Error {}

async function request(path, options = {}) {
  const response = await fetch("/api/household" + path, {
    ...options,
    keepalive: !!options.method,
    headers: options.method
      ? {
          "Content-Type": "application/json",
          "X-Kinly": "household",
          ...options.headers,
        }
      : options.headers,
  });
  if (response.status === 412 || response.status === 404)
    throw new Conflict("Wurde inzwischen auf einem anderen Gerät geändert.");
  if (response.status === 400) throw new Error("Bitte Eingaben prüfen.");
  if (!response.ok) throw new Error("Familiendaten sind nicht erreichbar.");
  if (response.status !== 204) return response.json();
}

function changes(item, known) {
  const patch = {};
  for (const key of fields) {
    const value = normalize[key](item[key]);
    if (key === "title" && !value) continue;
    if (value !== normalize[key](known[key])) patch[key] = value;
  }
  return Object.keys(patch).length ? patch : null;
}

function useWrites(snapshot, cache) {
  /** @type {import("vue").Ref<string[]>} */
  const drafts = ref([]);
  let busy = 0;
  let timer;
  let queue = Promise.resolve();

  // Serialize writes so each one sends the version the previous one produced.
  function enqueue(job, recover) {
    busy++;
    cache.cancelQueries({ key: ["household"] });
    queue = queue
      .then(job)
      .catch((error) => {
        if (recover) {
          const content = recover();
          if (!drafts.value.includes(content)) drafts.value.push(content);
        }
        notify(
          error instanceof Conflict
            ? error.message
            : "Speichern nicht bestätigt. Bitte prüfen.",
        );
      })
      .finally(() => {
        if (--busy === 0) {
          cache.cancelQueries({ key: ["household"] });
          return snapshot.refetch();
        }
      });
    return queue;
  }

  return {
    enqueue,
    drafts,
    idle: () => !busy,
    pending: () => !!timer,
    debounce(job) {
      clearTimeout(timer);
      timer = job
        ? setTimeout(() => {
            timer = undefined;
            job();
          }, 400)
        : undefined;
    },
  };
}
function useFamilySync({ enqueue, mutateAsync }) {
  let knownFamily = null;
  let familyVersion = 0;
  function saveFamily() {
    if (!knownFamily || family.join("\n") === knownFamily.join("\n")) return;
    const members = [...family];
    knownFamily = members;
    enqueue(
      async () => {
        const saved = await mutateAsync({
          path: "/family",
          method: "PUT",
          body: { members },
          version: familyVersion,
        });
        familyVersion = saved.version;
      },
      () => members.join(", "),
    );
  }
  watch(family, saveFamily, { deep: true });

  return (data) => {
    familyVersion = data.familyVersion;
    knownFamily = [...data.family];
    roles.splice(0, roles.length, ...data.roles);
    family.splice(0, family.length, ...data.family);
    if (currentParent.value)
      currentParent.value.name = family[currentParent.value.person];
  };
}
function draftText(task) {
  return [
    task.title,
    task.notes,
    task.due,
    family[task.person] ?? "Alle",
    task.done ? "Erledigt" : "Offen",
  ]
    .filter(Boolean)
    .join("\n");
}
function useTaskSync({ known, enqueue, mutateAsync, debounce }) {
  function flush() {
    for (const item of sharedTasks.value) {
      const before = known.get(item.id);
      const patch = before && changes(item, before);
      if (!patch) continue;
      known.set(item.id, { ...before, ...patch });
      enqueue(
        async () => {
          const row = await mutateAsync({
            path: "/tasks/" + item.id,
            method: "PATCH",
            body: patch,
            version: item.version,
          });
          known.set(row.id, row);
          item.version = row.version;
        },
        () => draftText(item),
      );
    }
  }
  watch(
    sharedTasks,
    () => {
      const dirty = sharedTasks.value.some(
        (item) => known.has(item.id) && changes(item, known.get(item.id)),
      );
      debounce(dirty ? flush : null);
    },
    { deep: true },
  );
  return flush;
}
function installTaskCreation({ known, enqueue, mutateAsync }, router) {
  household.create = (item) => {
    const draft = {
      id: "neu-" + crypto.randomUUID(),
      title: item.title.trim(),
      person: item.person ?? -1,
      done: !!item.done,
      due: item.due || undefined,
      notes: item.notes || undefined,
    };
    sharedTasks.value.unshift(draft);
    enqueue(
      async () => {
        const row = await mutateAsync({
          path: "/tasks",
          method: "POST",
          body: {
            title: draft.title,
            person: draft.person,
            done: draft.done,
            due: draft.due ?? null,
            notes: draft.notes ?? "",
          },
        });
        known.set(row.id, row);
        const index = sharedTasks.value.findIndex((task) => task.id === draft.id);
        // Deleted before the server answered: remove it there too.
        if (index < 0)
          return mutateAsync({
            path: "/tasks/" + row.id,
            method: "DELETE",
            version: row.version,
          });
        // Keep edits made while the task was being created; flush sends them.
        const current = sharedTasks.value[index];
        if (router.currentRoute.value.path === "/aufgaben/" + draft.id)
          router.replace("/aufgaben/" + row.id);
        const kept = {};
        for (const key of fields) kept[key] = current[key];
        sharedTasks.value[index] = {
          ...row,
          ...kept,
          id: row.id,
          version: row.version,
        };
        notify("Aufgabe hinzugefügt");
      },
      () => draftText(draft),
    );
  };
}
function installTaskRemoval({ known, enqueue, mutateAsync }) {
  household.remove = (item) => {
    const index = sharedTasks.value.indexOf(item);
    if (index < 0) return;
    sharedTasks.value.splice(index, 1);
    notify("Eintrag gelöscht", () => household.create?.(item));
    if (typeof item.id !== "number") return;
    known.delete(item.id);
    enqueue(() =>
      mutateAsync({
        path: "/tasks/" + item.id,
        method: "DELETE",
        version: item.version,
      }),
    );
  };
}
function useHouseholdRefresh(snapshot, { idle, pending, debounce }, flush) {
  const poll = setInterval(() => {
    if (!document.hidden && idle()) snapshot.refresh();
  }, 30000);
  function flushSoon() {
    if (pending()) {
      debounce(null);
      flush();
    }
  }
  const visible = () => (document.hidden ? flushSoon() : idle() && snapshot.refresh());
  document.addEventListener("focusout", flushSoon);
  document.addEventListener("visibilitychange", visible);
  onUnmounted(() => {
    clearInterval(poll);
    debounce(null);
    document.removeEventListener("focusout", flushSoon);
    document.removeEventListener("visibilitychange", visible);
    household.create = household.remove = null;
  });
}
export function useHousehold() {
  const router = useRouter();
  const cache = useQueryCache();
  const snapshot = useQuery({
    key: ["household"],
    query: ({ signal }) => request("", { signal }),
    staleTime: 10000,
  });
  const { mutateAsync } = useMutation({
    /** @param {{path:string,method:string,body?:object,version?:number}} change */
    mutation: ({ path, method, body, version }) =>
      request(path, {
        method,
        headers: version === undefined ? {} : { "If-Match": String(version) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
  });

  const known = new Map();
  const sync = { known, mutateAsync, ...useWrites(snapshot, cache) };
  const applyFamily = useFamilySync(sync);
  const flush = useTaskSync(sync);
  installTaskCreation(sync, router);
  installTaskRemoval(sync);
  useHouseholdRefresh(snapshot, sync, flush);
  watch(
    snapshot.data,
    (data) => {
      if (!data || !sync.idle() || sync.pending()) return;
      known.clear();
      for (const task of data.tasks) known.set(task.id, task);
      sharedTasks.value = data.tasks.map((task) => ({ ...task })).reverse();
      applyFamily(data);
    },
    { immediate: true },
  );
  return { ...snapshot, drafts: sync.drafts };
}
