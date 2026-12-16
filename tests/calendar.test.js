import { test, expect } from "bun:test";
import { createRenderer, nextTick } from "vue";
import { createPinia } from "pinia";
import { PiniaColada } from "@pinia/colada";
import { createRouter, createMemoryHistory } from "vue-router";

function mockBrowser() {
  const stored = new Map();
  globalThis.document = {
    documentElement: { dataset: { calendar: "google" } },
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.localStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  };
  return stored;
}
async function calendarHarness() {
  const { useGoogleCalendar, useEventWrite, kidsWeek } =
    await import("@/composables/useGoogleCalendar");

  const { useHousehold } = await import("@/composables/useHousehold");
  const { householdApi } = await import("../server/household.ts");
  const { Database } = await import("bun:sqlite");
  const db = new Database(":memory:");
  const household = householdApi(db);
  const data = new Map();
  const calls = [];
  globalThis.fetch = async (url, options) => {
    if (typeof url === "string" && url.startsWith("/api/household"))
      return household(new Request("http://kinly" + url, options));
    const method = options.method ?? "GET";
    calls.push([method, url, options.headers]);
    if (method === "GET") return Response.json([...data.values()]);
    if (method === "DELETE") {
      data.delete("abc");
      return new Response(null, { status: 204 });
    }
    const event = { ...JSON.parse(options.body), id: "abc", etag: '"v1"' };
    data.set(event.id, event);
    return Response.json(event);
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: {} },
      { path: "/kinder", component: {}, meta: { standalone: true } },
    ],
  });
  await router.push("/");
  let actions;
  const app = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
  }).createApp({
    setup() {
      useGoogleCalendar();
      useHousehold();
      actions = useEventWrite();
      return () => null;
    },
  });
  app.use(createPinia()).use(PiniaColada).use(router).mount({});
  return {
    actions,
    calls,
    router,
    kidsWeek,
    household,
    close: () => {
      app.unmount();
      db.close();
    },
  };
}
test("Google mode reads fresh events, syncs shared tasks and invalidates after writes", async () => {
  const original = globalThis.fetch;
  const stored = mockBrowser();
  const { schedule, tasks, addItem } = await import("@/stores/items");
  const { dayKey } = await import("@/utils/dates");
  const today = dayKey(new Date());
  const { actions, calls, router, kidsWeek, household, close } = await calendarHarness();
  const flush = () => Bun.sleep(10);
  try {
    await flush();
    expect(calls[0][1]).toBe("/api/events?day=" + today.slice(0, 7) + "-01");
    expect(schedule(today)).toEqual([]);
    addItem({ title: "Aufgabe für heute", person: 0 });
    expect(tasks()[0].title).toBe("Aufgabe für heute");
    await flush();
    const snapshot = async () =>
      await (await household(new Request("http://kinly/api/household"))).json();
    expect((await snapshot()).tasks[0].title).toBe("Aufgabe für heute");
    tasks()[0].done = true;
    await Bun.sleep(460);
    expect((await snapshot()).tasks[0].done).toBe(true);
    const entry = {
      title: "Testtermin Google",
      person: 2,
      day: today,
      time: "15:00",
    };
    expect(await actions.write(entry)).toBe(true);
    await nextTick();
    expect(schedule(today)[0]).toMatchObject(entry);
    expect(stored.get("kinly-items") ?? "").not.toContain(entry.title);
    expect(await actions.write({ ...schedule(today)[0], time: "17:30" })).toBe(true);
    await nextTick();
    expect(schedule(today)[0].time).toBe("17:30");
    expect(calls.find(([m]) => m === "PATCH")[2]["If-Match"]).toBe('"v1"');
    expect(await actions.write(schedule(today)[0], true)).toBe(true);
    await nextTick();
    expect(schedule(today)).toEqual([]);
    await router.push("/kinder");
    kidsWeek.value = "2035-09-10";
    await flush();
    expect(calls.at(-1)[1]).toBe("/api/events?day=2035-09-01");
  } finally {
    close();
    globalThis.fetch = original;
    delete globalThis.document;
    delete globalThis.localStorage;
  }
});

test("the wall sends only a bearer token, ignores stale replies and clears events on revocation", async () => {
  const original = globalThis.fetch;
  const { ref, effectScope, nextTick } = await import("vue");
  const { useWallWeek } = await import("@/composables/useWallWeek");
  const { googleEvents } = await import("@/stores/items");
  const scope = effectScope();
  const offset = ref(0),
    today = ref("2026-03-26");
  const calls = [];
  globalThis.fetch = (url, options) =>
    new Promise((resolve) => calls.push({ url, options, resolve }));
  try {
    const wall = scope.run(() => useWallWeek("sample", today, offset));
    expect(calls[0].options.credentials).toBe("omit");
    expect(calls[0].options.headers.Authorization).toBe("Bearer sample");
    offset.value = 1;
    await nextTick();
    expect(calls[1].url).toBe("/api/wall/week?offset=1");
    calls[1].resolve(Response.json({ today: today.value, events: [{ title: "Next" }] }));
    await Bun.sleep(1);
    calls[0].resolve(Response.json({ today: today.value, events: [{ title: "Old" }] }));
    await Bun.sleep(1);
    expect(googleEvents.value[0].title).toBe("Next");
    const outage = wall.loadWall();
    calls[2].resolve(new Response(null, { status: 502 }));
    await outage;
    expect(wall.stale.value).toBe(true);
    expect(googleEvents.value[0].title).toBe("Next");
    const refresh = wall.loadWall();
    calls[3].resolve(new Response(null, { status: 401 }));
    await refresh;
    expect(googleEvents.value).toEqual([]);
    expect(wall.wallError.value).toContain("gesperrt");
    expect(wall.stale.value).toBe(false);
  } finally {
    scope.stop();
    globalThis.fetch = original;
  }
});

test("the wall returns home after inactivity and stops showing expired offline data", async () => {
  const { setSystemTime } = await import("bun:test");
  const { ref, effectScope } = await import("vue");
  const { useWallWeek } = await import("@/composables/useWallWeek");
  const { googleEvents } = await import("@/stores/items");
  const original = globalThis.fetch;
  const scope = effectScope();
  const today = ref("2026-03-26"),
    offset = ref(1);
  try {
    setSystemTime(new Date(2026, 2, 26, 10));
    globalThis.fetch = async () =>
      Response.json({ today: today.value, events: [{ title: "Plan" }] });
    const wall = scope.run(() => useWallWeek("sample", today, offset));
    await Bun.sleep(5);
    setSystemTime(new Date(2026, 2, 26, 10, 4));
    await wall.loadWall();
    await Bun.sleep(5);
    expect(offset.value).toBe(0);
    expect(googleEvents.value).toHaveLength(1);
    globalThis.fetch = async () => {
      throw new Error("no connection");
    };
    setSystemTime(new Date(2026, 2, 26, 10, 20));
    await wall.loadWall();
    expect(googleEvents.value).toHaveLength(0);
    expect(wall.stale.value).toBe(false);
  } finally {
    scope.stop();
    setSystemTime();
    globalThis.fetch = original;
  }
});
