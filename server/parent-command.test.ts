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

test("reset requires a parent slot and factor removal requires explicit confirmation", () => {
  const people: Profile[] = [
    { person: 0, name: "A", role: "parent" },
    { person: 1, name: "B", role: "child" },
  ];
  expect(parentCommand(["--reset-password", "0"], people)).toEqual({
    action: "reset",
    profile: people[0],
  });
  const recover = "--recover-account";
  const confirm = "--remove-factors";
  expect(parentCommand([recover, "0", confirm], people)).toEqual({
    action: "recover",
    profile: people[0],
  });
  for (const args of [
    ["--reset-password"],
    ["--reset-password", "0", "extra"],
    ["--reset-password", "1"],
    ["--reset-password", "2"],
    [recover, "0"],
    [recover, "0", "extra"],
    [recover, "1", confirm],
    [recover, "2", confirm],
    [recover, "0", confirm, "extra"],
  ])
    expect(() => parentCommand(args, people)).toThrow();
});
