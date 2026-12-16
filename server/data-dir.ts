import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// A separate SQLite file outside the swappable directory provides process
// locks released by the OS, even after a crash. A server holds a reserved
// lock, CLI/backup readers share it, and restore needs exclusive access.
export function dataLock(dir: string, mode: "server" | "reader" | "restore") {
  const file = resolve(dir) + ".lock";
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const lock = new Database(file, { create: true });
  try {
    lock.run("PRAGMA busy_timeout = 0");
    lock.run(
      { reader: "BEGIN", server: "BEGIN IMMEDIATE", restore: "BEGIN EXCLUSIVE" }[mode],
    );
    lock.query("SELECT count(*) FROM sqlite_schema").get();
  } catch {
    lock.close();
    throw new Error("Kinly data is in use. Stop the app before replacing it.");
  }
  return {
    [Symbol.dispose]() {
      lock.close();
    },
  };
}
export function dataDir(local: boolean, mode: "server" | "reader") {
  const dir = join(Bun.env.KINLY_DATA_DIR || ".kinly", local ? "local" : "family");
  const lock = dataLock(dir, mode);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return { dir, ...lock };
}
