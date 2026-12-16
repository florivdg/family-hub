import { test, expect } from "bun:test";
import { createRenderer } from "vue";
import { createPinia } from "pinia";
import { PiniaColada, useQuery } from "@pinia/colada";
import { createRouter, createMemoryHistory } from "vue-router";

test("Pip sends, polls while pending and confirms calendar proposals", async () => {
  const original = globalThis.fetch;
  globalThis.document = {
    hidden: false,
    documentElement: { dataset: { calendar: "google" } },
  };
  const ownStorage = !globalThis.localStorage;
  if (ownStorage)
    globalThis.localStorage = { getItem: () => null, setItem() {} };
  const { usePip } = await import("@/composables/usePip");
  const { text, fileSize } = await import("@/stores/chat");
  const state = { enabled: true, messages: [] };
  const calls = [];
  let polls = 0;
  let events = 0;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? "GET";
    calls.push({ method, url, headers: options.headers, body: options.body });
    if (url.startsWith("/api/events")) {
      events++;
      return Response.json([]);
    }
    if (method === "GET") {
      const pending = state.messages.find((m) => m.status === "pending");
      if (pending && ++polls > 1) {
        pending.status = "done";
        state.messages.push({
          id: "r1",
          mine: false,
          status: "done",
          body: "Hier ist der Plan.",
          files: [{ name: "Woche.pdf", url: "/files/1", size: 2048 }],
          proposal: { summary: "Schwimmen Fr 16 Uhr", state: "pending" },
        });
      }
      return Response.json(structuredClone(state));
    }
    if (url === "/api/pip") {
      const { message, id } = JSON.parse(options.body);
      state.messages.push({ id, mine: true, body: message, status: "pending" });
      return new Response(null, { status: 202 });
    }
    if (url === "/api/pip/r1/decision") {
      if (!JSON.parse(options.body).confirm)
        return Response.json({ error: "Nein" }, { status: 409 });
      state.messages[1].proposal.state = "confirmed";
      return Response.json({ ok: true });
    }
    return Response.json({ error: "Unbekannt" }, { status: 404 });
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: {} }],
  });
  await router.push("/");
  let pip;
  const app = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
  }).createApp({
    setup() {
      pip = usePip();
      useQuery({ key: ["events", "x"], query: () => fetch("/api/events") });
      return () => null;
    },
  });
  const flush = (ms = 10) => Bun.sleep(ms);
  try {
    app.use(createPinia()).use(PiniaColada).use(router).mount({});
    await flush();
    expect(pip.messages.value).toEqual([]);
    text.value = "Wochenplan als PDF";
    expect(pip.send(text.value, "2026-12-16")).toBe(true);
    expect(text.value).toBe("");
    expect(pip.messages.value[0]).toMatchObject({
      mine: true,
      status: "pending",
    });
    await flush();
    const post = calls.find((c) => c.method === "POST");
    expect(post.headers["X-Kinly"]).toBe("pip");
    expect(JSON.parse(post.body)).toMatchObject({
      message: "Wochenplan als PDF",
      day: "2026-12-16",
    });
    expect(JSON.parse(post.body).id).toBe(pip.messages.value[0].id);
    expect(pip.thinking.value).toBe(true);
    expect(pip.send("Noch was", "2026-12-16")).toBe(false);
    await flush(1700);
    expect(pip.thinking.value).toBe(false);
    expect(pip.messages.value[1].files[0].name).toBe("Woche.pdf");
    expect(await pip.decide("r1", false)).toBe(false);
    const before = events;
    expect(await pip.decide("r1", true)).toBe(true);
    await flush();
    const decision = calls.findLast((c) => c.url.endsWith("/decision"));
    expect(decision.headers["X-Kinly"]).toBe("pip");
    expect(events).toBeGreaterThan(before);
    expect(pip.messages.value[1].proposal.state).toBe("confirmed");
    expect(fileSize(2048)).toBe("2 KB");
  } finally {
    app.unmount();
    globalThis.fetch = original;
    delete globalThis.document;
    if (ownStorage) delete globalThis.localStorage;
  }
});
