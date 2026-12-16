import { expect, test } from "bun:test";

test("the installed app starts at home with matching PNG sizes and public shortcuts", async () => {
  const manifest = await Bun.file("public/manifest.webmanifest").json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/");
  expect(manifest.scope).toBe("/");
  expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  for (const { src, sizes } of [
    ...manifest.icons,
    { src: "/icons/kinly-180.png", sizes: "180x180" },
  ]) {
    const file = new DataView(await Bun.file("public" + src).arrayBuffer());
    expect(file.getUint32(0)).toBe(0x89504e47);
    expect(file.getUint32(16) + "x" + file.getUint32(20)).toBe(sizes);
  }
  for (const shortcut of manifest.shortcuts) expect(shortcut.url).not.toMatch(/[?#]/);
});

async function worker() {
  const handlers = {};
  const origin = "https://kinly.test";
  const previous = globalThis.self;
  globalThis.self = {
    location: { origin },
    addEventListener: (type, fn) => (handlers[type] = fn),
  };
  try {
    await import("../public/sw.js");
  } finally {
    globalThis.self = previous;
  }
  return { handlers, origin };
}

test("only app navigations fall back to a public page, never data or mutations", async () => {
  const { handlers, origin } = await worker();
  const original = {
    fetch: globalThis.fetch,
    self: globalThis.self,
    caches: globalThis.caches,
  };
  const saved = [];
  const cache = {
    match: async (path) => (saved.includes(path) ? new Response("offline") : undefined),
    add: async (request) => saved.push(new URL(request.url).pathname),
  };
  globalThis.self = { location: { origin } };
  globalThis.caches = { open: async () => cache };
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  function navigate(path, overrides = {}) {
    /** @type {Promise<Response> | undefined} */
    let result;
    handlers.fetch({
      request: {
        url: new URL(path, origin).href,
        method: "GET",
        mode: "navigate",
        ...overrides,
      },
      respondWith: (promise) => (result = promise),
    });
    return result;
  }
  try {
    /** @type {Promise<void>} */
    let install;
    handlers.install({ waitUntil: (promise) => (install = promise) });
    await Promise.resolve(install);
    expect(saved).toEqual(["/offline.html"]);
    for (const path of ["/", "/kalender/termin/neu", "/pip", "/kinder"])
      expect(await (await Promise.resolve(navigate(path))).text()).toBe("offline");
    for (const path of [
      "/api/me",
      "/api/pip/files/test",
      "/0.jpg",
      "https://elsewhere.test/",
    ])
      expect(navigate(path)).toBeUndefined();
    expect(navigate("/", { method: "POST" })).toBeUndefined();
    expect(navigate("/pip", { mode: "cors" })).toBeUndefined();
    globalThis.fetch = async () => new Response("fresh");
    expect(await (await Promise.resolve(navigate("/"))).text()).toBe("fresh");
    expect(saved).toEqual(["/offline.html"]);
  } finally {
    Object.assign(globalThis, original);
  }
});

test("returning to Kinly updates today and the greeting after midnight", async () => {
  const { effectScope } = await import("vue");
  const { setSystemTime } = await import("bun:test");
  const { useClock, today, relativeDay, hour } = await import("@/stores/clock");
  const original = globalThis.document;
  const events = new EventTarget();
  const scope = effectScope();
  try {
    globalThis.document = events;
    setSystemTime(new Date(2026, 11, 31, 23, 59));
    scope.run(useClock);
    expect(today.value).toBe("2026-12-31");
    expect(relativeDay("2027-01-01")).toBe("Morgen");
    setSystemTime(new Date(2027, 0, 1, 7, 30));
    events.dispatchEvent(new Event("visibilitychange"));
    expect(today.value).toBe("2027-01-01");
    expect(relativeDay(today.value)).toBe("Heute");
    expect(hour.value).toBe(7);
  } finally {
    setSystemTime();
    events.dispatchEvent(new Event("visibilitychange"));
    scope.stop();
    globalThis.document = original;
  }
});
