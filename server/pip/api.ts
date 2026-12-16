import type { Database } from "bun:sqlite";
import { and, desc, eq, isNotNull, lt, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { integer, text, blob, sqliteTable } from "drizzle-orm/sqlite-core";
import * as v from "valibot";
import { apply, type Change, type Services } from "./actions.ts";
import type { Respond, Job } from "./agent.ts";

// Every turn, thread and file belongs to one parent. Rows written before
// accounts existed stay private until explicitly assigned by the server CLI.
const turns = sqliteTable("pip_turns", {
  seq: integer("seq").primaryKey({ autoIncrement: true }),
  id: text("id").notNull().unique(),
  owner: text("owner"),
  thread: text("thread"),
  message: text("message").notNull(),
  day: text("day").notNull(),
  body: text("body").notNull().default(""),
  status: text("status").notNull().default("pending"),
  change: text("proposal", { mode: "json" }).$type<Change>(),
  decision: text("decision"),
  files: text("files", { mode: "json" }).$type<
    { url: string; name: string; size: number }[]
  >(),
});
const threads = sqliteTable("pip_threads", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  title: text("title").notNull(),
  created: integer("created").notNull(),
  updated: integer("updated").notNull(),
});
const downloads = sqliteTable("pip_files", {
  id: text("id").primaryKey(),
  owner: text("owner"),
  name: text("name").notNull(),
  bytes: blob("bytes", { mode: "buffer" }).notNull(),
});
const uuid = v.pipe(v.string(), v.uuid());
const rename = v.object({
  title: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(),
    v.maxLength(80),
    v.transform((title) => title.replace(/\s+/g, " ")),
  ),
});
const threadPath = /^\/api\/pip\/threads\/([0-9a-f-]{36})$/;
const submit = v.object({
  id: uuid,
  thread: uuid,
  message: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(2000)),
  day: v.pipe(v.string(), v.isoDate()),
});
const PAGE = 50;
const error = (status: number, error: string) => Response.json({ error }, { status });
const accepted = () => new Response(null, { status: 202 });
const notFound = () => error(404, "Nicht gefunden.");

function migrate(database: Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS pip_turns (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, message TEXT NOT NULL,day TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',proposal TEXT, decision TEXT, files TEXT);
    CREATE TABLE IF NOT EXISTS pip_files (id TEXT PRIMARY KEY, name TEXT NOT NULL,bytes BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS pip_threads (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL,
      created INTEGER NOT NULL, updated INTEGER NOT NULL);
  `);
  const columns = (table: string) =>
    (database.query(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
      (c) => c.name,
    );
  const turnColumns = columns("pip_turns");
  if (!turnColumns.includes("owner"))
    database.exec("ALTER TABLE pip_turns ADD COLUMN owner TEXT");
  if (!turnColumns.includes("thread"))
    database.exec("ALTER TABLE pip_turns ADD COLUMN thread TEXT");
  if (!columns("pip_files").includes("owner"))
    database.exec("ALTER TABLE pip_files ADD COLUMN owner TEXT");
  database.exec(`
    CREATE INDEX IF NOT EXISTS pip_turns_thread ON pip_turns (owner, thread, seq);
    CREATE INDEX IF NOT EXISTS pip_threads_owner ON pip_threads (owner, updated);
  `);
}

// Only the server operator can assign the former shared conversation.
// Move referenced downloads in the same transaction, leaving orphans private.
export function importLegacyChat(database: Database, owner: string) {
  if (!owner) throw new Error("Missing parent");
  migrate(database);
  return database.transaction(() => {
    const thread = crypto.randomUUID();
    const moved = database.run(
      "UPDATE pip_turns SET owner=?,thread=? WHERE owner IS NULL AND thread IS NULL",
      [owner, thread],
    ).changes;
    if (!moved) return 0;
    const now = Date.now();
    database.run(
      "INSERT INTO pip_threads (id,owner,title,created,updated) VALUES (?,?,?,?,?)",
      [thread, owner, "Bisheriger Chat", now, now],
    );
    database.run(
      `UPDATE pip_files SET owner=? WHERE owner IS NULL AND '/api/pip/files/' || id IN (
      SELECT json_extract(file.value,'$.url') FROM pip_turns t,json_each(t.files) file WHERE t.owner=? AND t.thread=?
    )`,
      [owner, owner, thread],
    );
    return moved;
  })();
}

type ChatDb = ReturnType<typeof drizzle> & { $client: Database };
const ownedThread = (owner: string, id: string) =>
  and(eq(threads.id, id), eq(threads.owner, owner));
function renameThread(db: ChatDb, owner: string, id: string, body: unknown) {
  const parsed = v.safeParse(rename, body);
  if (!parsed.success)
    return error(400, "Bitte einen Namen mit 1 bis 80 Zeichen eingeben.");
  const result = db
    .update(threads)
    .set({ title: parsed.output.title, updated: Date.now() })
    .where(ownedThread(owner, id))
    .returning({ id: threads.id, title: threads.title, updated: threads.updated })
    .get();
  return result ? Response.json(result) : notFound();
}

function deleteThread(db: ChatDb, owner: string, id: string) {
  return db.$client.transaction(() => {
    const filter = ownedThread(owner, id);
    if (!db.select().from(threads).where(filter).get()) return notFound();
    const history = and(eq(turns.owner, owner), eq(turns.thread, id));
    // A reply could still create downloads, or a confirmed action could be
    // running outside SQLite. Let it finish before discarding its record.
    const active = db
      .select({ seq: turns.seq })
      .from(turns)
      .where(
        and(history, or(eq(turns.status, "pending"), eq(turns.decision, "applying"))),
      )
      .get();
    if (active) return error(409, "Pip arbeitet noch. Bitte danach erneut versuchen.");
    db.$client.run(
      `DELETE FROM pip_files WHERE owner=? AND '/api/pip/files/' || id IN (
        SELECT json_extract(file.value,'$.url') FROM pip_turns t,json_each(t.files) file
        WHERE t.owner=? AND t.thread=?
      )`,
      [owner, owner, id],
    );
    db.delete(turns).where(history).run();
    db.delete(threads).where(filter).run();
    return new Response(null, { status: 204 });
  })();
}
function recordTurn(
  db: ChatDb,
  owner: string,
  input: v.InferOutput<typeof submit>,
  existing: boolean,
) {
  const now = Date.now();
  db.$client.transaction(() => {
    if (existing)
      db.update(threads)
        .set({ updated: now })
        .where(ownedThread(owner, input.thread))
        .run();
    else
      db.insert(threads)
        .values({
          id: input.thread,
          owner,
          title: input.message.replace(/\s+/g, " ").slice(0, 60),
          created: now,
          updated: now,
        })
        .run();
    db.insert(turns)
      .values({ ...input, owner })
      .run();
  })();
}
const page = (db: ChatDb, owner: string, thread: string, before?: number) =>
  db
    .select()
    .from(turns)
    .where(
      and(
        eq(turns.owner, owner),
        eq(turns.thread, thread),
        before ? lt(turns.seq, before) : undefined,
      ),
    )
    .orderBy(desc(turns.seq))
    .limit(PAGE + 1)
    .all();
const show = (row: typeof turns.$inferSelect) => [
  { id: row.id + "-user", mine: true, body: row.message, status: "done" },
  {
    id: row.id,
    mine: false,
    body: row.body,
    status: row.status,
    files: row.files ?? [],
    proposal: row.change
      ? {
          state: row.decision,
          summary: row.change.summary,
          resource: row.change.resource,
          day: row.change.day,
        }
      : undefined,
  },
];

async function complete(db: ChatDb, job: Job & { owner: string }, run: Respond) {
  const { owner } = job;
  try {
    const answer = await run(job);
    db.$client.transaction(() => {
      const files = answer.files?.map(({ name, bytes }) => {
        const id = crypto.randomUUID();
        db.insert(downloads)
          .values({ id, owner, name, bytes: Buffer.from(bytes) })
          .run();
        return { url: "/api/pip/files/" + id, name, size: bytes.byteLength };
      });
      db.update(turns)
        .set({
          body: answer.body,
          status: "done",
          files,
          change: answer.change,
          decision: answer.change ? "pending" : null,
        })
        .where(and(eq(turns.id, job.id), eq(turns.owner, owner)))
        .run();
    })();
  } catch {
    db.update(turns)
      .set({
        body: "Pip konnte die Anfrage nicht abschließen. Bitte erneut versuchen.",
        status: "error",
      })
      .where(and(eq(turns.id, job.id), eq(turns.owner, owner)))
      .run();
  }
}

function readThread(db: ChatDb, owner: string, id: string, url: URL) {
  const found = db.select().from(threads).where(ownedThread(owner, id)).get();
  // A thread that does not exist yet is an empty new chat. Another
  // parent's thread looks exactly the same, so nothing leaks.
  if (!found)
    return Response.json({
      id,
      title: "",
      messages: [],
      more: false,
      cursor: null,
    });
  const raw = url.searchParams.get("before");
  const before = raw && /^\d{1,15}$/.test(raw) ? Number(raw) : undefined;
  const rows = page(db, owner, found.id, before);
  const more = rows.length > PAGE;
  const shown = rows.slice(0, PAGE).reverse();
  return Response.json({
    id: found.id,
    title: found.title,
    messages: shown.flatMap(show),
    more,
    cursor: more ? shown[0].seq : null,
  });
}
function download(db: ChatDb, owner: string, id: string) {
  const found = db
    .select()
    .from(downloads)
    .where(
      and(eq(downloads.id, id), isNotNull(downloads.owner), eq(downloads.owner, owner)),
    )
    .get();
  if (!found) return error(404, "Datei nicht gefunden.");
  return new Response(new Uint8Array(found.bytes), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition":
        'attachment; filename="' + found.name.replace(/[^\w.-]/g, "_") + '"',
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
function read(db: ChatDb, enabled: boolean, owner: string, url: URL) {
  const { pathname } = url;
  if (pathname === "/api/pip" || pathname === "/api/pip/threads") {
    const list = db
      .select({
        id: threads.id,
        title: threads.title,
        updated: threads.updated,
      })
      .from(threads)
      .where(eq(threads.owner, owner))
      .orderBy(desc(threads.updated))
      .all();
    return Response.json({ enabled, threads: list });
  }
  const thread = threadPath.exec(pathname);
  if (thread) return readThread(db, owner, thread[1], url);
  const file = /^\/api\/pip\/files\/([a-f0-9-]+)$/.exec(pathname);
  if (file) return download(db, owner, file[1]);
  return error(405, "Nicht unterstützt.");
}
function duplicateSubmission(
  db: ChatDb,
  owner: string,
  input: v.InferOutput<typeof submit>,
) {
  const duplicate = db.select().from(turns).where(eq(turns.id, input.id)).get();
  if (duplicate)
    return duplicate.owner === owner &&
      duplicate.thread === input.thread &&
      duplicate.message === input.message &&
      duplicate.day === input.day
      ? accepted()
      : error(409, "Anfrage bereits vergeben.");
}
function send(db: ChatDb, respond: Respond | undefined, owner: string, body: unknown) {
  if (!respond) return error(503, "Für Pip fehlt der API-Schlüssel.");
  const parsed = v.safeParse(submit, body);
  if (!parsed.success) return error(400, "Bitte Nachricht und Datum prüfen.");
  const input = parsed.output;
  const duplicate = duplicateSubmission(db, owner, input);
  if (duplicate) return duplicate;
  const existing = db.select().from(threads).where(eq(threads.id, input.thread)).get();
  if (existing && existing.owner !== owner) return notFound();
  if (
    db
      .select({ seq: turns.seq })
      .from(turns)
      .where(and(eq(turns.owner, owner), eq(turns.status, "pending")))
      .get()
  )
    return error(409, "Pip bearbeitet gerade eine Anfrage.");
  const history = JSON.stringify(
    page(db, owner, input.thread)
      .slice(0, 6)
      .reverse()
      .map((t) => ({
        user: t.message,
        answer: t.body.slice(0, 1200),
        proposal: t.change?.summary,
        state: t.decision,
      })),
  );
  recordTurn(db, owner, input, !!existing);
  void complete(
    db,
    {
      id: input.id,
      day: input.day,
      message: input.message,
      history,
      owner,
    },
    respond,
  );
  return accepted();
}
async function decide(
  db: ChatDb,
  services: Services,
  owner: string,
  id: string,
  body: unknown,
) {
  const parsed = v.safeParse(v.object({ confirm: v.boolean() }), body);
  if (!parsed.success) return error(400, "Ungültige Entscheidung.");
  const confirm = parsed.output.confirm;
  // Claim exactly once, before awaiting Google. Never accept edits from the
  // client here, and only for the parent who asked.
  const row = db
    .update(turns)
    .set({ decision: confirm ? "applying" : "cancelled" })
    .where(and(eq(turns.id, id), eq(turns.owner, owner), eq(turns.decision, "pending")))
    .returning()
    .get();
  if (!row?.change) return error(409, "Dieser Vorschlag ist nicht mehr offen.");
  if (confirm) {
    const ok = await apply(services, row.change).catch(() => false);
    db.update(turns)
      .set({ decision: ok ? "confirmed" : "failed" })
      .where(and(eq(turns.id, row.id), eq(turns.owner, owner)))
      .run();
    if (!ok)
      return error(
        409,
        "Bitte zuerst den aktuellen Stand prüfen. Die Änderung konnte nicht bestätigt werden.",
      );
  }
  return Response.json({ ok: true });
}
async function manageThread(
  db: ChatDb,
  owner: string,
  pathname: string,
  request: Request,
) {
  const thread = threadPath.exec(pathname);
  if (!thread) return notFound();
  if (request.method === "DELETE") return deleteThread(db, owner, thread[1]);
  return renameThread(db, owner, thread[1], await request.json().catch(() => null));
}
export function pipApi(database: Database, services: Services, respond?: Respond) {
  migrate(database);
  const db = drizzle({ client: database });
  // A crash may have happened after an external side effect. Never replay it.
  db.update(turns)
    .set({
      status: "error",
      body: "Die Anfrage wurde unterbrochen. Bitte erneut versuchen.",
    })
    .where(eq(turns.status, "pending"))
    .run();
  db.update(turns)
    .set({ decision: "failed" })
    .where(eq(turns.decision, "applying"))
    .run();

  return async (request: Request, owner: string): Promise<Response> => {
    if (!owner || typeof owner !== "string") return error(401, "Bitte anmelden.");
    const url = new URL(request.url);
    const { pathname } = url;
    if (request.method === "GET") {
      const response = read(db, !!respond, owner, url);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    if (!["POST", "PATCH", "DELETE"].includes(request.method))
      return error(405, "Nicht unterstützt.");
    if (request.headers.get("x-kinly") !== "pip") return error(403, "Ungültige Anfrage.");
    if (request.method !== "POST") return manageThread(db, owner, pathname, request);
    const body = await request.json().catch(() => null);
    if (pathname === "/api/pip") return send(db, respond, owner, body);
    const decision = /^\/api\/pip\/([a-f0-9-]+)\/decision$/.exec(pathname);
    if (!decision) return notFound();
    return decide(db, services, owner, decision[1], body);
  };
}
