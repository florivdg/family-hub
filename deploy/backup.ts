#!/usr/bin/env bun
/**
 * Encrypted Kinly backups.
 *
 *   bun deploy/backup.ts keygen                 print a new backup key
 *   bun deploy/backup.ts create [label]         snapshot, encrypt, prune. A labelled
 *                                               one is never pruned (before an update)
 *   bun deploy/backup.ts verify <file>          decrypt and check a backup
 *   bun deploy/backup.ts restore <file> [--replace] [--target <dir>]
 *   bun deploy/backup.ts prune
 *
 * SQLite files are copied with `VACUUM INTO`, a consistent snapshot taken
 * inside a read transaction, so the app can keep running during `create`.
 * Archives are zip (fflate) encrypted with AES-256-GCM; the key lives in a
 * separate file that is never written next to the backups.
 */
import { dataLock } from "../server/data-dir.ts";
import { Database } from "bun:sqlite";
import { unzipSync, zipSync } from "fflate";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const MAGIC = new TextEncoder().encode("KINLYBK1");
const NAME = /^kinly-(\d{8})T(\d{6})Z\.kbak$/;

type Manifest = {
  format: 1;
  createdAt: string;
  files: Record<string, { sha256: string; size: number }>;
};

const sha256 = (bytes: Uint8Array) =>
  new Bun.CryptoHasher("sha256").update(bytes).digest("hex");

async function importKey(path: string) {
  const raw = Buffer.from(readFileSync(path, "utf8").trim(), "base64");
  if (raw.length !== 32)
    throw new Error("Backup key must be 32 bytes, base64 encoded (keygen).");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encrypt(plain: Uint8Array<ArrayBuffer>, key: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: MAGIC },
      key,
      plain,
    ),
  );
  const out = new Uint8Array(MAGIC.length + iv.length + sealed.length);
  out.set(MAGIC);
  out.set(iv, MAGIC.length);
  out.set(sealed, MAGIC.length + iv.length);
  return out;
}

async function decrypt(data: Uint8Array<ArrayBuffer>, key: CryptoKey) {
  if (!MAGIC.every((byte, i) => data[i] === byte)) throw new Error("Not a Kinly backup.");
  const iv = data.subarray(MAGIC.length, MAGIC.length + 12);
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData: MAGIC },
        key,
        data.slice(MAGIC.length + 12),
      ),
    );
  } catch {
    throw new Error("Backup cannot be decrypted: wrong key or damaged file.");
  }
}

function integrity(path: string) {
  const db = new Database(path, { readonly: true });
  try {
    const row = db.query("PRAGMA integrity_check").get() as {
      integrity_check: string;
    };
    if (row.integrity_check !== "ok")
      throw new Error(basename(path) + ": " + row.integrity_check);
  } finally {
    db.close();
  }
}

/** Builds the plaintext archive: the application and authentication databases plus auth.secret. */
function snapshot(dataDir: string, now = new Date()) {
  const work = mkdtempSync(join(tmpdir(), "kinly-snapshot-"));
  try {
    const files: Record<string, Uint8Array> = {};
    const names = readdirSync(dataDir).filter(
      (n) => n === "auth.sqlite" || n === "kinly.sqlite",
    );
    if (!names.includes("auth.sqlite")) throw new Error("Missing auth.sqlite");
    if (!names.includes("kinly.sqlite")) throw new Error("No kinly.sqlite in " + dataDir);
    if (!existsSync(join(dataDir, "auth.secret")))
      throw new Error("No auth.secret in " + dataDir);
    for (const name of names.sort()) {
      const copy = join(work, name);
      // Read-write (but never written) so the last connection to close
      // removes the -wal/-shm files instead of leaving them behind.
      const db = new Database(join(dataDir, name), {
        readwrite: true,
        create: false,
      });
      try {
        db.run("PRAGMA busy_timeout = 10000");
        db.query("VACUUM INTO ?").run(copy);
      } finally {
        db.close();
      }
      integrity(copy);
      files[name] = readFileSync(copy);
    }
    files["auth.secret"] = readFileSync(join(dataDir, "auth.secret"));
    const manifest: Manifest = { format: 1, createdAt: now.toISOString(), files: {} };
    for (const [name, bytes] of Object.entries(files))
      manifest.files[name] = { sha256: sha256(bytes), size: bytes.length };
    files["manifest.json"] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
    return zipSync(files, { level: 6 });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Unpacks an archive into `dir` and proves every file is intact. */
function unpack(archive: Uint8Array, dir: string) {
  const entries = unzipSync(archive);
  const manifestBytes = entries["manifest.json"];
  if (!manifestBytes) throw new Error("Backup has no manifest.");
  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as Manifest;
  if (manifest.format !== 1) throw new Error("Unknown backup format.");
  const listed = Object.keys(manifest.files).sort();
  const present = Object.keys(entries)
    .filter((n) => n !== "manifest.json")
    .sort();
  if (listed.join() !== present.join())
    throw new Error("Backup contents do not match its manifest.");
  if (
    !["kinly.sqlite", "auth.sqlite", "auth.secret"].every((name) => listed.includes(name))
  )
    throw new Error("Incomplete backup.");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const name of listed) {
    if (name !== basename(name)) throw new Error("Unsafe file name " + name);
    const bytes = entries[name]!;
    if (sha256(bytes) !== manifest.files[name]!.sha256)
      throw new Error(name + " is damaged (checksum mismatch).");
    writeFileSync(join(dir, name), bytes, { mode: 0o600 });
    if (name.endsWith(".sqlite")) integrity(join(dir, name));
  }
  return manifest;
}

// An upgrade snapshot must survive ordinary daily/monthly pruning.
function archiveName(now: Date, release?: string) {
  if (!release) return backupName(now);
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(release)) throw new Error("Invalid release");
  return backupName(now).replace("kinly-", "kinly-before-" + release + "-");
}
function backupName(now: Date) {
  const iso = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
  return "kinly-" + iso + ".kbak";
}

/**
 * Keeps the newest backup of each of the last `daily` days that have one and
 * the newest of each of the last `monthly` months. Unknown files are ignored.
 */
export function toDelete(names: string[], daily: number, monthly: number) {
  const backups = names
    .filter((n) => NAME.test(n))
    .sort()
    .reverse();
  const keep = new Set<string>();
  const days = new Set<string>();
  const months = new Set<string>();
  for (const name of backups) {
    const day = NAME.exec(name)![1]!;
    if (!days.has(day) && days.size < daily) {
      days.add(day);
      keep.add(name);
    }
    const month = day.slice(0, 6);
    if (!months.has(month) && months.size < monthly) {
      months.add(month);
      keep.add(name);
    }
  }
  if (backups[0]) keep.add(backups[0]);
  return backups.filter((n) => !keep.has(n));
}

/** Atomically swaps a verified restore into `target`, keeping the old data. */
function install(staged: string, target: string, replace: boolean, now = new Date()) {
  let previous: string | undefined;
  if (existsSync(target) && readdirSync(target).length > 0) {
    if (!replace)
      throw new Error(target + " is not empty. Stop the app and pass --replace.");
    // A non-empty WAL or rollback journal means the app is running or crashed
    // mid-write. (macOS SQLite keeps empty -wal files after a clean close.)
    const live = readdirSync(target).filter(
      (n) => /-(wal|journal)$/.test(n) && statSync(join(target, n)).size > 0,
    );
    if (live.length)
      throw new Error(
        "Found " +
          live.join(", ") +
          ": the app still runs or did not shut down cleanly. Stop it first.",
      );
    previous = target + ".pre-restore-" + backupName(now).slice(6, 22);
    renameSync(target, previous);
  } else if (existsSync(target)) {
    rmSync(target, { recursive: true });
  }
  try {
    renameSync(staged, target);
  } catch (error) {
    if (previous) renameSync(previous, target);
    throw error;
  }
  return previous;
}

/** The app keeps open file handles, so it must be stopped before a restore. */
async function refuseWhileRunning(healthUrl: string | undefined) {
  if (!healthUrl) return;
  const running = await fetch(healthUrl, { signal: AbortSignal.timeout(2000) })
    .then(() => true)
    .catch(() => false);
  if (running)
    throw new Error("Kinly still answers at " + healthUrl + ". Stop it first.");
}

function retention(input: string | undefined, fallback: number) {
  const n = Number(input || fallback);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error("Invalid retention period");
  return n;
}
function settings() {
  const dataRoot = Bun.env.KINLY_DATA_DIR || ".kinly";
  return {
    dataDir: Bun.env.KINLY_BACKUP_SOURCE || join(dataRoot, "family"),
    backupDir: Bun.env.KINLY_BACKUP_DIR || "/backups",
    keyFile: Bun.env.KINLY_BACKUP_KEY_FILE || "/run/secrets/kinly_backup_key",
    daily: retention(Bun.env.KINLY_BACKUP_KEEP_DAILY, 14),
    monthly: retention(Bun.env.KINLY_BACKUP_KEEP_MONTHLY, 6),
  };
}

function prune(backupDir: string, daily: number, monthly: number) {
  for (const name of toDelete(readdirSync(backupDir), daily, monthly)) {
    rmSync(join(backupDir, name));
    console.log("pruned", name);
  }
}

// Never revive an old session, remembered device or revoked display token.
function clearAccess(dir: string) {
  for (const [name, tables] of [
    ["auth.sqlite", ["session", "verification"]],
    ["kinly.sqlite", ["wall_links"]],
  ] as const) {
    const db = new Database(join(dir, name), { readwrite: true, create: false });
    try {
      db.run("PRAGMA secure_delete = ON");
      for (const table of tables) {
        if (
          db.query("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table)
        )
          db.run("DELETE FROM " + table);
      }
    } finally {
      db.close();
    }
  }
}
function rehearsalTarget(input: string | undefined, replace: boolean) {
  if (
    !input ||
    replace ||
    !resolve(input).startsWith(resolve(tmpdir()) + "/") ||
    existsSync(input)
  )
    throw new Error("Use a new temporary directory for --target, without --replace.");
  return resolve(input);
}
async function restore(args: string[], dataDir: string, archive: Uint8Array) {
  const targetFlag = args.indexOf("--target");
  const target =
    targetFlag > 0
      ? rehearsalTarget(args[targetFlag + 1], args.includes("--replace"))
      : dataDir;
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  if (targetFlag < 0) await refuseWhileRunning(Bun.env.KINLY_APP_HEALTH_URL);
  using _lock = dataLock(target, "restore");
  const staged = mkdtempSync(target + ".restore-");
  try {
    const manifest = unpack(archive, staged);
    clearAccess(staged);
    const previous = install(staged, target, args.includes("--replace"));
    console.log("restored backup from", manifest.createdAt, "into", target);
    if (previous) console.log("previous data kept in", previous);
  } catch (error) {
    rmSync(staged, { recursive: true, force: true });
    throw error;
  }
  return;
}
async function create(s: ReturnType<typeof settings>, label?: string) {
  // The backup before the very first deploy has nothing to save.
  if (
    label &&
    !["auth.sqlite", "kinly.sqlite"].some((n) => existsSync(join(s.dataDir, n)))
  ) {
    console.log("no data yet, nothing to back up");
    return;
  }
  const key = await importKey(s.keyFile);
  const now = new Date();
  using _lock = dataLock(s.dataDir, "reader");
  const sealed = await encrypt(snapshot(s.dataDir, now), key);
  // Prove the archive round-trips before it counts as a backup.
  const check = mkdtempSync(join(tmpdir(), "kinly-verify-"));
  try {
    unpack(await decrypt(sealed, key), check);
  } finally {
    rmSync(check, { recursive: true, force: true });
  }
  mkdirSync(s.backupDir, { recursive: true, mode: 0o700 });
  const out = join(s.backupDir, archiveName(now, label));
  if (existsSync(out)) throw new Error("Backup name already in use");
  writeFileSync(out + ".partial", sealed, { mode: 0o600, flag: "wx", flush: true });
  renameSync(out + ".partial", out);
  console.log("created", out, sealed.length, "bytes");
  prune(s.backupDir, s.daily, s.monthly);
}
async function main(args: string[]) {
  const s = settings();
  const [command, file] = args;
  if (command === "keygen") {
    console.log(
      Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64"),
    );
    return;
  }
  if (command === "create") return create(s, file);
  if (command === "prune") return prune(s.backupDir, s.daily, s.monthly);
  if ((command === "verify" || command === "restore") && file) {
    const key = await importKey(s.keyFile);
    const archive = await decrypt(new Uint8Array(readFileSync(file)), key);
    if (command === "verify") {
      const check = mkdtempSync(join(tmpdir(), "kinly-verify-"));
      try {
        const manifest = unpack(archive, check);
        console.log("ok", manifest.createdAt, Object.keys(manifest.files).join(", "));
      } finally {
        rmSync(check, { recursive: true, force: true });
      }
      return;
    }
    return restore(args, s.dataDir, archive);
  }
  console.error(
    "usage: backup.ts keygen | create | prune | verify <file> | restore <file> [--replace] [--target <dir>]",
  );
  process.exit(2);
}

if (import.meta.main)
  await main(Bun.argv.slice(2)).catch((error) => {
    console.error("backup failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
