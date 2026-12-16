import { test, expect } from "bun:test";
import { parentCommand } from "./parent-command.ts";
import type { Profile } from "./household.ts";

test("the parent CLI requires an explicit parent for provisioning and import", () => {
  const profiles: Profile[] = [
    { person: 0, name: "A", role: "parent" },
    { person: 1, name: "B", role: "child" },
  ];
  const email = "example@example.test";
  expect(parentCommand(["--list"], profiles)).toEqual({ action: "list" });
  expect(parentCommand(["0", email], profiles)).toEqual({
    action: "create",
    profile: profiles[0],
    email,
  });
  expect(parentCommand(["--import-chat", "0"], profiles)).toEqual({
    action: "import",
    profile: profiles[0],
  });
  for (const args of [
    [],
    ["--import-chat"],
    ["--import-chat", "1"],
    ["1", email],
    ["2", email],
    ["0", "invalid"],
    ["--list", "0"],
  ])
    expect(() => parentCommand(args, profiles)).toThrow();
});
