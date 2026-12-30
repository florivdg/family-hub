import { Database } from "bun:sqlite";
import { afterAll, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toDelete } from "./backup.ts";

// Synthetic data only: nothing here touches .kinly or real secrets.
const root = mkdtempSync(join(tmpdir(), "kinly-backup-test-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const script = join(import.meta.dir, "backup.ts");
const data = join(root, "data", "family");
const backups = join(root, "backups");
const keyFile = join(root, "secrets", "backup.key");

async function run(...args: string[]) {
  const proc = Bun.spawn(["bun", script, ...args], {
    env: {
      ...process.env,
      KINLY_BACKUP_SOURCE: data,
      KINLY_BACKUP_DIR: backups,
      KINLY_BACKUP_KEY_FILE: keyFile,
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { out, err, code };
}

function verifyRestored() {
  const db = new Database(join(data, "kinly.sqlite"), { readonly: true });
  expect(
    db
      .query("SELECT title FROM tasks ORDER BY id")
      .all()
      .map((r: any) => r.title),
  ).toEqual(["Brotdose packen", "Turnbeutel"]);
  expect(db.query("SELECT * FROM wall_links").all()).toEqual([]);
  db.close();
  const accounts = new Database(join(data, "auth.sqlite"), { readonly: true });
  expect(accounts.query("SELECT * FROM session").all()).toEqual([]);
  expect(accounts.query("SELECT * FROM verification").all()).toEqual([]);
  expect(accounts.query("SELECT * FROM user").all()).toHaveLength(1);
  accounts.close();
  expect(existsSync(join(data, "flue.sqlite"))).toBeFalse();
  const kept = readdirSync(join(root, "data")).find((n) =>
    n.startsWith("family.pre-restore-"),
  );
  expect(kept).toBeDefined();
  expect(readFileSync(join(root, "data", kept!, "auth.secret"), "utf8")).toBe(
    "changed-after-backup",
  );
}
function seed() {
  mkdirSync(data, { recursive: true });
  writeFileSync(join(data, "auth.secret"), "synthetic-secret");
  const kinly = new Database(join(data, "kinly.sqlite"), { create: true });
  kinly.run("PRAGMA journal_mode = WAL");
  kinly.exec(
    "CREATE TABLE wall_links(digest TEXT); INSERT INTO wall_links VALUES ('token')",
  );
  kinly.run("CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT)");
  kinly.run("INSERT INTO tasks (title) VALUES ('Brotdose packen')");
  const flue = new Database(join(data, "flue.sqlite"), { create: true });
  flue.run("PRAGMA journal_mode = WAL");
  flue.run("CREATE TABLE runs (id TEXT)");
  flue.run("INSERT INTO runs VALUES ('run-1')");
  const auth = new Database(join(data, "auth.sqlite"), { create: true });
  auth.exec(
    "CREATE TABLE session(id TEXT); INSERT INTO session VALUES ('old'); CREATE TABLE verification(value TEXT); INSERT INTO verification VALUES ('trusted')",
  );
  auth.run("CREATE TABLE user (id TEXT)");
  auth.run("INSERT INTO user VALUES ('parent')");
  auth.close();
  flue.close();
  return kinly; // stays open: the backup must work while the app runs
}

test("only a labelled backup accepts that there is no data before the first deploy", async () => {
  const first = await run("create", "update");
  expect(first.code).toBe(0);
  expect(first.out).toContain("nothing to back up");
  expect((await run("create")).code).toBe(1);
  expect(existsSync(backups)).toBeFalse();
});

test("encrypted backup round-trips through a safe restore", async () => {
  const live = seed();
  mkdirSync(join(root, "secrets"));
  const key = await run("keygen");
  expect(key.code).toBe(0);
  writeFileSync(keyFile, key.out, { mode: 0o600 });

  // A write that still sits in the WAL must be in the snapshot.
  live.run("INSERT INTO tasks (title) VALUES ('Turnbeutel')");
  expect(existsSync(join(data, "kinly.sqlite-wal"))).toBe(true);
  const created = await run("create");
  expect(created.err).toBe("");
  expect(created.code).toBe(0);
  const [file] = readdirSync(backups);
  expect(file).toMatch(/^kinly-\d{8}T\d{6}Z\.kbak$/);
  const sealed = readFileSync(join(backups, file!));
  expect(sealed.includes(Buffer.from("Brotdose"))).toBe(false);
  expect(sealed.includes(Buffer.from("synthetic-secret"))).toBe(false);

  const verified = await run("verify", join(backups, file!));
  expect(verified.code).toBe(0);
  expect(verified.out).toContain("auth.secret");
  expect(verified.out).not.toContain("flue.sqlite");

  // Restoring over live data is refused while the app holds the database.
  const busy = await run("restore", join(backups, file!), "--replace");
  expect(busy.code).toBe(1);
  expect(busy.err).toContain("Stop it first");
  const noFlag = await run("restore", join(backups, file!));
  expect(noFlag.err).toContain("--replace");
  live.close(); // clean shutdown checkpoints and removes the WAL

  writeFileSync(join(data, "auth.secret"), "changed-after-backup");
  const restored = await run("restore", join(backups, file!), "--replace");
  expect(restored.err).toBe("");
  expect(restored.code).toBe(0);
  expect(readFileSync(join(data, "auth.secret"), "utf8")).toBe("synthetic-secret");
  verifyRestored();
  // Restore into a fresh directory, e.g. on a new server.
  const fresh = join(root, "fresh", "family");
  const elsewhere = await run("restore", join(backups, file!), "--target", fresh);
  expect(elsewhere.code).toBe(0);
  expect(readdirSync(fresh).sort()).toEqual([
    "auth.secret",
    "auth.sqlite",
    "kinly.sqlite",
  ]);

  // Tampering and wrong keys are detected before anything is written.
  const damaged = Buffer.from(sealed);
  damaged[damaged.length - 5]! ^= 1;
  writeFileSync(join(root, "damaged.kbak"), damaged);
  const tampered = await run(
    "restore",
    join(root, "damaged.kbak"),
    "--target",
    join(root, "x"),
  );
  expect(tampered.code).toBe(1);
  expect(tampered.err).toContain("cannot be decrypted");
  expect(existsSync(join(root, "x"))).toBe(false);
  writeFileSync(keyFile, (await run("keygen")).out);
  const wrongKey = await run("verify", join(backups, file!));
  expect(wrongKey.code).toBe(1);
  expect(wrongKey.err).toContain("wrong key");
}, 30000);

test("retention keeps recent days, month ends and never the last backup", () => {
  const names = [
    "kinly-20261216T030000Z.kbak",
    "kinly-20261215T030000Z.kbak",
    "kinly-20261215T020000Z.kbak",
    "kinly-20261214T030000Z.kbak",
    "kinly-20261130T030000Z.kbak",
    "kinly-20261101T030000Z.kbak",
    "kinly-20261031T030000Z.kbak",
    "kinly-20260901T030000Z.kbak",
    "notes.txt",
    "kinly-20261216T040000Z.kbak.partial",
  ];
  expect(toDelete(names, 2, 2).sort()).toEqual([
    "kinly-20260901T030000Z.kbak",
    "kinly-20261031T030000Z.kbak",
    "kinly-20261101T030000Z.kbak",
    "kinly-20261214T030000Z.kbak",
    "kinly-20261215T020000Z.kbak",
  ]);
  expect(toDelete(["kinly-20200101T000000Z.kbak"], 0, 0)).toEqual([]);
});

test("an idle server excludes restore, and a release backup survives daily pruning", async () => {
  const { dataLock } = await import("../server/data-dir.ts");
  const folder = join(root, "locks");
  {
    using _server = dataLock(folder, "server");
    using _reader = dataLock(folder, "reader");
    expect(() => dataLock(folder, "restore")).toThrow("in use");
    expect(() => dataLock(folder, "server")).toThrow("in use");
  }
  using _exclusive = dataLock(folder, "restore");
  expect(() => dataLock(folder, "reader")).toThrow("in use");
  const pinned = "kinly-before-f00baa-20261216T030000Z.kbak";
  expect(toDelete([pinned, "kinly-20261216T031500Z.kbak"], 1, 1)).toEqual([]);
});
