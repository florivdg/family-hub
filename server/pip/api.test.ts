import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { householdApi } from "../household.ts";
import { localCalendar } from "../local-calendar.ts";
import { home, readWeek, planEvent, planTask } from "./actions.ts";
import { pipApi, importLegacyChat } from "./api.ts";
import type { Respond } from "./agent.ts";

const day = "2026-12-16";
const thread = crypto.randomUUID();
const turn = (t = thread) => ({
  id: crypto.randomUUID(),
  thread: t,
  day,
  message: "Plan",
});
const A = "parent-a";
const B = "parent-b";
const as =
  (api: (r: Request, u: string) => Promise<Response>, user = A) =>
  (r: Request) =>
    api(r, user);
const request = (path: string, body?: object) =>
  new Request(
    "http://kinly/api/pip" + path,
    body
      ? {
          method: "POST",
          headers: { "X-Kinly": "pip" },
          body: JSON.stringify(body),
        }
      : undefined,
  );
function setup() {
  const db = new Database(":memory:");
  const services = { calendar: localCalendar(db), household: householdApi(db) };
  return { db, services };
}

test("submission deduplication, single approval and durable file retrieval", async () => {
  const { db, services } = setup();
  let calls = 0;
  const run: Respond = async () => {
    calls++;
    return {
      body: "OK",
      change: planEvent(
        { action: "create", title: "Test", time: "16:00", day },
        new Map(),
        [],
      ),
      files: [{ name: "Pip.pdf", bytes: new TextEncoder().encode("%PDF-test") }],
    };
  };
  const api = as(pipApi(db, services, run));
  const input = turn();
  for (let i = 0; i < 2; i++) expect((await api(request("", input))).status).toBe(202);
  expect(calls).toBe(1);
  expect((await readWeek(services, day)).events).toHaveLength(0);
  const path = "/" + input.id + "/decision";
  const results = await Promise.all(
    [true, true].map((confirm) => api(request(path, { confirm }))),
  );
  expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
  expect((await readWeek(services, day)).events).toHaveLength(1);
  const reopen = as(pipApi(db, services));
  const chat = (await (await reopen(request("/threads/" + thread))).json()) as any;
  expect(chat.messages[1].proposal.state).toBe("confirmed");
  expect(chat.messages[1].proposal.body).toBeUndefined();
  const file = await reopen(new Request("http://kinly" + chat.messages[1].files[0].url));
  expect(await file.text()).toBe("%PDF-test");
  expect((await reopen(request("", turn()))).status).toBe(503);
  expect(
    (await api(new Request("http://kinly/api/pip", { method: "POST" }))).status,
  ).toBe(403);
  db.close();
});

test("cancelled tasks and stale approvals cannot mutate the household", async () => {
  const { db, services } = setup();
  const current = await home(services);
  const change = planTask({ title: "Schulsachen", action: "create" }, current);
  const api = as(pipApi(db, services, async () => ({ body: "OK", change })));
  const first = turn();
  await api(request("", first));
  const path = "/" + first.id + "/decision";
  expect((await api(request(path, { confirm: false }))).status).toBe(200);
  expect((await api(request(path, { confirm: true }))).status).toBe(409);
  expect((await home(services)).tasks).toHaveLength(0);
  const next = turn();
  await api(request("", next));
  await api(request("/" + next.id + "/decision", { confirm: true }));
  expect((await home(services)).tasks[0].title).toBe("Schulsachen");
  const snap = await home(services);
  const remove = planTask({ id: snap.tasks[0].id, action: "delete" }, snap);
  const ask = as(
    pipApi(db, services, async () => ({
      body: "OK",
      change: remove,
    })),
  );
  const last = turn();
  await ask(request("", last));
  await services.household(
    new Request("http://kinly/api/household/tasks/1", {
      method: "PATCH",
      headers: { "x-kinly": "household", "if-match": "1" },
      body: JSON.stringify({ done: true }),
    }),
  );
  expect(
    (await ask(request("/" + last.id + "/decision", { confirm: true }))).status,
  ).toBe(409);
  expect((await home(services)).tasks[0].done).toBe(true);
  db.close();
});

test("restart marks interrupted work as failed without replay", async () => {
  const { db, services } = setup();
  const api = as(pipApi(db, services, () => new Promise(() => {})));
  await api(request("", turn()));
  expect((await api(request("", turn()))).status).toBe(409);
  const reopen = as(pipApi(db, services));
  const result = (await (await reopen(request("/threads/" + thread))).json()) as any;
  expect(result.messages[1].status).toBe("error");
  db.close();
});

const json = async (r: Promise<Response>) => (await r).json() as any;
test("legacy messages and downloads stay private until assigned once", async () => {
  const { db, services } = setup();
  // Pre-account schema with one legacy turn and file.
  db.exec(`CREATE TABLE pip_turns (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, message TEXT NOT NULL,day TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',proposal TEXT, decision TEXT, files TEXT);
    CREATE TABLE pip_files (id TEXT PRIMARY KEY, name TEXT NOT NULL,bytes BLOB NOT NULL);
    INSERT INTO pip_turns (id, message, day, body, status) VALUES ('legacy', 'Alt', '${day}', 'Alt', 'done');
    INSERT INTO pip_files (id, name, bytes) VALUES ('00000000-0000-0000-0000-000000000000', 'a.pdf', x'00');`);
  const raw = pipApi(db, services);
  const a = as(raw, A),
    b = as(raw, B);
  expect((await raw(request(""), "")).status).toBe(401);
  // Legacy data is preserved but nobody sees it.
  expect((await json(a(request("")))).threads).toEqual([]);
  expect(
    (
      await a(
        new Request("http://kinly/api/pip/files/00000000-0000-0000-0000-000000000000"),
      )
    ).status,
  ).toBe(404);
  expect(db.query("SELECT owner FROM pip_turns WHERE id='legacy'").get()).toEqual({
    owner: null,
  });
  db.run("UPDATE pip_turns SET files=? WHERE id='legacy'", [
    JSON.stringify([{ url: "/api/pip/files/00000000-0000-0000-0000-000000000000" }]),
  ]);
  expect(importLegacyChat(db, A)).toBe(1);
  expect(importLegacyChat(db, B)).toBe(0);
  const old = (await json(a(request("")))).threads.find(
    (t: { title: string }) => t.title === "Bisheriger Chat",
  );
  expect((await json(a(request("/threads/" + old.id)))).messages).toHaveLength(2);
  expect((await json(b(request("/threads/" + old.id)))).messages).toHaveLength(0);
  const legacyFile = "http://kinly/api/pip/files/00000000-0000-0000-0000-000000000000";
  expect((await a(new Request(legacyFile))).status).toBe(200);
  expect((await b(new Request(legacyFile))).status).toBe(404);
  db.close();
});

test("threads, decisions and downloads stay private per parent", async () => {
  const { db, services } = setup();
  const jobs: any[] = [];
  const change = planTask({ title: "Privat", action: "create" }, await home(services));
  const raw = pipApi(db, services, async (job) => {
    jobs.push(job);
    return {
      body: "OK " + job.message,
      change,
      files: [{ name: "Pip.pdf", bytes: new Uint8Array([1]) }],
    };
  });
  const a = as(raw, A);
  const b = as(raw, B);
  // Two threads for A with history kept separately.
  const t1 = crypto.randomUUID();
  const t2 = crypto.randomUUID();
  const first = { ...turn(t1), message: "Eins" };
  await a(request("", first));
  await Bun.sleep(5);
  await a(request("", { ...turn(t2), message: "Zwei" }));
  await Bun.sleep(5);
  expect(jobs[0].owner).toBe(A);
  expect(JSON.parse(jobs[1].history)).toEqual([]);
  const list = (await json(a(request("")))).threads;
  expect(list.map((t: any) => t.title)).toEqual(["Zwei", "Eins"]);
  // B sees nothing of A and cannot write into A's thread or reuse its ids.
  expect((await json(b(request("")))).threads).toEqual([]);
  expect((await json(b(request("/threads/" + t1)))).messages).toEqual([]);
  expect((await b(request("", { ...turn(t1), message: "Hack" }))).status).toBe(404);
  expect((await b(request("", { ...first, thread: crypto.randomUUID() }))).status).toBe(
    409,
  );
  expect((await b(request("/" + first.id + "/decision", { confirm: true }))).status).toBe(
    409,
  );
  expect((await home(services)).tasks).toHaveLength(0);
  const own = await json(a(request("/threads/" + t1)));
  expect(own.messages[1].body).toBe("OK Eins");
  const fileUrl = "http://kinly" + own.messages[1].files[0].url;
  expect((await b(new Request(fileUrl))).status).toBe(404);
  expect((await a(new Request(fileUrl))).status).toBe(200);
  expect((await a(request("/" + first.id + "/decision", { confirm: true }))).status).toBe(
    200,
  );
  db.close();
});
test("old messages beyond one page can be reopened", async () => {
  const { db, services } = setup();
  const api = as(pipApi(db, services, async (job) => ({ body: job.message })));
  const t = crypto.randomUUID();
  for (let i = 0; i < 55; i++) {
    await api(request("", { ...turn(t), message: "M" + i }));
    await Bun.sleep(1);
  }
  const first = (await (await api(request("/threads/" + t))).json()) as any;
  expect(first.messages).toHaveLength(100);
  expect(first.more).toBe(true);
  expect(first.messages[0].body).toBe("M5");
  const older = (await (
    await api(request("/threads/" + t + "?before=" + first.cursor))
  ).json()) as any;
  expect(
    older.messages.map((m: any) => m.body).filter((b: string, i: number) => i % 2 === 0),
  ).toEqual(["M0", "M1", "M2", "M3", "M4"]);
  expect(older.more).toBe(false);
  db.close();
});

const manage = (id: string, title?: unknown) =>
  new Request("http://kinly/api/pip/threads/" + id, {
    method: title === undefined ? "DELETE" : "PATCH",
    headers: { "X-Kinly": "pip" },
    body: title === undefined ? undefined : JSON.stringify({ title }),
  });

test("only the owner can rename a saved chat, including while Pip is offline", async () => {
  const { db, services } = setup();
  const api = as(pipApi(db, services, async () => ({ body: "Antwort" })));
  await api(request("", turn()));
  const raw = pipApi(db, services);
  const a = as(raw);
  const b = as(raw, B);
  const path = "/threads/" + thread;
  for (const method of ["PATCH", "DELETE"]) {
    const unmarked = new Request("http://kinly/api/pip" + path, { method });
    expect((await a(unmarked)).status).toBe(403);
  }
  expect((await b(manage(thread, "Fremd"))).status).toBe(404);
  expect((await b(manage(thread))).status).toBe(404);
  for (const title of ["  ", "x".repeat(81), null, 2])
    expect((await a(manage(thread, title))).status).toBe(400);
  expect((await json(a(request(path)))).title).toBe("Plan");
  const saved = await json(a(manage(thread, "  Unser \n Urlaub  ")));
  expect(saved).toMatchObject({ id: thread, title: "Unser Urlaub" });
  expect((await json(a(request(path)))).messages).toHaveLength(2);
  expect((await json(a(request("")))).threads).toEqual([saved]);
  expect((await json(b(request("/threads")))).threads).toEqual([]);
  expect((await a(request(""))).headers.get("Cache-Control")).toContain("no-store");
  db.close();
});

test("deletion clears decisions and linked downloads only for the target chat", async () => {
  const { db, services } = setup();
  const change = planTask({ title: "Privat", action: "create" }, await home(services));
  const raw = pipApi(db, services, async () => ({
    body: "OK",
    change,
    files: [{ name: "Plan.pdf", bytes: new Uint8Array([1]) }],
  }));
  const a = as(raw);
  const b = as(raw, B);
  const first = turn();
  const other = crypto.randomUUID();
  const foreign = crypto.randomUUID();
  const add = async (api: typeof a, input: ReturnType<typeof turn>) => {
    await api(request("", input));
    const page = await json(api(request("/threads/" + input.thread)));
    const file = page.messages.at(-1).files[0].url;
    return () => api(new Request("http://kinly" + file));
  };
  const file = await add(a, first);
  const secondFile = await add(a, turn());
  const kept = await add(a, turn(other));
  const privateFile = await add(b, turn(foreign));
  const path = "/" + first.id + "/decision";
  expect((await b(manage(thread))).status).toBe(404);
  expect((await file()).status).toBe(200);
  expect((await a(manage(thread))).status).toBe(204);
  expect((await a(manage(thread))).status).toBe(404);
  expect((await a(manage(thread, "Neu"))).status).toBe(404);
  expect((await json(a(request("/threads/" + thread)))).messages).toEqual([]);
  expect((await json(a(request("")))).threads).toMatchObject([{ id: other }]);
  expect((await json(b(request("")))).threads).toMatchObject([{ id: foreign }]);
  expect((await a(request(path, { confirm: true }))).status).toBe(409);
  expect((await home(services)).tasks).toHaveLength(0);
  expect((await file()).status).toBe(404);
  expect((await secondFile()).status).toBe(404);
  expect((await kept()).status).toBe(200);
  expect((await privateFile()).status).toBe(200);
  db.close();
});

test("cannot delete in-flight replies or approvals", async () => {
  const { db, services } = setup();
  const api = as(pipApi(db, services, () => new Promise(() => {})));
  await api(request("", turn()));
  expect((await api(manage(thread))).status).toBe(409);
  db.run("UPDATE pip_turns SET status='done', decision='applying'");
  expect((await api(manage(thread))).status).toBe(409);
  db.run("UPDATE pip_turns SET decision='confirmed'");
  expect((await api(manage(thread))).status).toBe(204);
  db.close();
});
