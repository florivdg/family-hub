import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { householdApi } from "../household.ts";
import { localCalendar } from "../local-calendar.ts";
import { home, readWeek, planEvent, planTask } from "./actions.ts";
import { pipApi } from "./api.ts";
import type { Respond } from "./agent.ts";

const day = "2026-12-16";
const turn = () => ({ id: crypto.randomUUID(), day, message: "Plan" });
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
      files: [
        { name: "Pip.pdf", bytes: new TextEncoder().encode("%PDF-test") },
      ],
    };
  };
  const api = pipApi(db, services, run);
  const input = turn();
  for (let i = 0; i < 2; i++)
    expect((await api(request("", input))).status).toBe(202);
  expect(calls).toBe(1);
  expect((await readWeek(services, day)).events).toHaveLength(0);
  const path = "/" + input.id + "/decision";
  const results = await Promise.all(
    [true, true].map((confirm) => api(request(path, { confirm }))),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await readWeek(services, day)).events).toHaveLength(1);
  const reopen = pipApi(db, services);
  const chat = (await (await reopen(request(""))).json()) as any;
  expect(chat.messages[1].proposal.state).toBe("confirmed");
  expect(chat.messages[1].proposal.body).toBeUndefined();
  const file = await reopen(
    new Request("http://kinly" + chat.messages[1].files[0].url),
  );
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
  const api = pipApi(db, services, async () => ({ body: "OK", change }));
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
  const ask = pipApi(db, services, async () => ({
    body: "OK",
    change: remove,
  }));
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
  const api = pipApi(db, services, () => new Promise(() => {}));
  await api(request("", turn()));
  expect((await api(request("", turn()))).status).toBe(409);
  const reopen = pipApi(db, services);
  const result = (await (await reopen(request(""))).json()) as any;
  expect(result.messages[1].status).toBe("error");
  db.close();
});
