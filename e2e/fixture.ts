// A throwaway Kinly instance. No inherited keys, existing data or external services.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Database } from "bun:sqlite";
import { authentication, authConfig, createParent } from "../server/auth.ts";
import { householdApi, profiles } from "../server/household.ts";
import { localCalendar } from "../server/local-calendar.ts";
import { pipApi } from "../server/pip/api.ts";
const root = mkdtempSync(join(tmpdir(), "kinly-e2e-"));
const port = "38941";
async function seed() {
  const dir = join(root, "local");
  const db = new Database(join(dir, "kinly.sqlite"), { create: true });
  const config = authConfig(dir, true);
  const authDb = new Database(join(dir, "auth.sqlite"), { create: true });
  const auth = await authentication(authDb, config);
  const services = { calendar: localCalendar(db), household: householdApi(db) };
  const agent = pipApi(db, services, async () => ({
    body: "**Heute**\n\n- Brot\n- Äpfel",
  }));
  for (const person of [0, 1]) {
    const id = await createParent(
      auth,
      profiles(db)[person],
      "test" + person + "@example.test",
      "offline-fixture-" + person,
    );
    await agent(
      new Request("http://localhost/api/pip", {
        method: "POST",
        headers: { "X-Kinly": "pip" },
        body: JSON.stringify({
          id: crypto.randomUUID(),
          thread: crypto.randomUUID(),
          message: "Morgen planen",
          day: "2026-03-26",
        }),
      }),
      id,
    );
  }
  await Bun.sleep(5);
  db.close();
  authDb.close();
}
try {
  mkdirSync(join(root, "local"));
  symlinkSync(resolve(".fallow/e2e/dist"), join(root, "dist"), "dir");
  await seed();
  const child = Bun.spawn(
    [process.execPath, "--no-env-file", resolve("server/index.ts"), "--local"],
    {
      cwd: root,
      env: { PORT: port, KINLY_DATA_DIR: root, PATH: process.env.PATH },
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  process.once("SIGTERM", () => child.kill());
  process.exitCode = await child.exited;
} finally {
  rmSync(root, { recursive: true, force: true });
}
