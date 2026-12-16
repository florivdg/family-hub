import { test, expect } from "bun:test";
import { taskLists } from "../src/utils/taskList";
test("home prioritizes overdue and due tasks without reordering the full task list", () => {
  const items = [
    { person: 1, done: true, due: "2026-03-01" },
    { person: 0 },
    { person: 1, due: "2026-04-04" },
    { person: -1, due: "2026-04-02" },
    { person: 0, due: "2026-04-01" },
  ];
  const { all, mine, open, due, preview } = taskLists(items, 1, "2026-04-02");
  expect(all).toBe(items);
  expect(open).toEqual(items.slice(1));
  expect(due).toEqual([items[4], items[3]]);
  expect(mine).toEqual([items[2], items[3]]);
  expect(preview).toEqual([items[4], items[3], items[1], items[2]]);
});
