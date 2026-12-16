import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { defaultFamily, householdApi } from "./household.ts";

const call = (
  path: string,
  method = "GET",
  body?: unknown,
  version?: number,
  header = "household",
) =>
  new Request("http://localhost/api/household" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Kinly": header,
      ...(version !== undefined && { "If-Match": String(version) }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test("starts empty with the default family and no demo tasks", async () => {
  const api = householdApi(new Database(":memory:"));
  const response = await api(call(""));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    family: defaultFamily,
    familyVersion: 0,
    roles: ["parent", "parent", "child", "child"],
    tasks: [],
  });
});

test("creates, edits, completes and deletes a shared task", async () => {
  const database = new Database(":memory:");
  const api = householdApi(database);
  const created = await api(
    call("/tasks", "POST", { title: "  Müll rausbringen ", person: 1 }),
  );
  expect(created.status).toBe(201);
  const task = await created.json();
  expect(task).toEqual({
    id: 1,
    title: "Müll rausbringen",
    person: 1,
    done: false,
    version: 1,
  });

  const edited = await api(
    call(
      "/tasks/1",
      "PATCH",
      { done: true, due: "2026-12-20", notes: "Gelb" },
      1,
    ),
  );
  expect(await edited.json()).toMatchObject({
    done: true,
    due: "2026-12-20",
    notes: "Gelb",
    version: 2,
  });

  // A second device keeps its persisted data across a fresh handler.
  const again = householdApi(database);
  const { tasks } = await (await again(call(""))).json();
  expect(tasks).toEqual([
    {
      id: 1,
      title: "Müll rausbringen",
      person: 1,
      done: true,
      due: "2026-12-20",
      notes: "Gelb",
      version: 2,
    },
  ]);

  expect((await api(call("/tasks/1", "PATCH", { due: "" }, 2))).status).toBe(
    200,
  );
  expect((await api(call("/tasks/1", "DELETE", undefined, 3))).status).toBe(
    204,
  );
  expect((await api(call("/tasks/1", "DELETE", undefined, 3))).status).toBe(
    404,
  );
});

test("rejects stale versions instead of losing updates", async () => {
  const api = householdApi(new Database(":memory:"));
  await api(call("/tasks", "POST", { title: "Blumen gießen" }));
  expect((await api(call("/tasks/1", "PATCH", { done: true }, 1))).status).toBe(
    200,
  );
  const stale = await api(call("/tasks/1", "PATCH", { title: "Andere" }, 1));
  expect(stale.status).toBe(412);
  expect(await stale.json()).toMatchObject({
    title: "Blumen gießen",
    done: true,
    version: 2,
  });
  expect((await api(call("/tasks/1", "DELETE", undefined, 1))).status).toBe(
    412,
  );
  expect((await api(call("/tasks/1", "PATCH", { done: false }))).status).toBe(
    428,
  );
});

test("guards writes and validates input", async () => {
  const api = householdApi(new Database(":memory:"));
  expect(
    (await api(call("/tasks", "POST", { title: "x" }, undefined, ""))).status,
  ).toBe(403);
  expect((await api(call("/tasks", "POST", { title: "   " }))).status).toBe(
    400,
  );
  expect(
    (await api(call("/tasks", "POST", { title: "x", person: 9 }))).status,
  ).toBe(400);
  expect(
    (await api(call("/tasks", "POST", { title: "x", due: "morgen" }))).status,
  ).toBe(400);
  expect(
    (await api(call("/tasks", "POST", { title: "x", id: 5, extra: 1 }))).status,
  ).toBe(201);
  const bad = new Request("http://localhost/api/household/tasks", {
    method: "POST",
    headers: { "X-Kinly": "household" },
    body: "{",
  });
  expect((await api(bad)).status).toBe(400);
  expect((await api(call("/nope"))).status).toBe(404);
});

test("onboards a family once and versions renames", async () => {
  const api = householdApi(new Database(":memory:"));
  const members = ["Ada", "Ben", "Anna", "Jan"];
  const first = await api(call("/family", "PUT", { members }, 0));
  expect(await first.json()).toEqual({ members, version: 1 });
  // A second device onboarding at the same time loses and gets the current family.
  const race = await api(call("/family", "PUT", { members: ["Eve"] }, 0));
  expect(race.status).toBe(412);
  expect(await race.json()).toEqual({ members, version: 1 });

  const grown = await api(
    call("/family", "PUT", { members: [...members, " Cleo "] }, 1),
  );
  expect(await grown.json()).toEqual({
    members: [...members, "Cleo"],
    version: 2,
  });
  expect(
    (await api(call("/family", "PUT", { members: ["Ada"] }, 2))).status,
  ).toBe(400);
  expect(
    (await api(call("/family", "PUT", { members: ["Ada", "", "C"] }, 2)))
      .status,
  ).toBe(400);
  const { family } = await (await api(call(""))).json();
  expect(family).toEqual([...members, "Cleo"]);
});
