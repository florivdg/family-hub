import type { Database } from "bun:sqlite";
import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { integer, text, blob, sqliteTable } from "drizzle-orm/sqlite-core";
import * as v from "valibot";
import { apply, type Change, type Services } from "./actions.ts";
import type { Respond, Job } from "./agent.ts";

const turns = sqliteTable("pip_turns", {
  seq: integer("seq").primaryKey({ autoIncrement: true }),
  id: text("id").notNull().unique(),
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
const downloads = sqliteTable("pip_files", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  bytes: blob("bytes", { mode: "buffer" }).notNull(),
});
const submit = v.object({
  id: v.pipe(v.string(), v.uuid()),
  message: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(2000)),
  day: v.pipe(v.string(), v.isoDate()),
});
const error = (status: number, error: string) =>
  Response.json({ error }, { status });
const accepted = () => new Response(null, { status: 202 });

export function pipApi(
  database: Database,
  services: Services,
  respond?: Respond,
) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS pip_turns (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, message TEXT NOT NULL,day TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',proposal TEXT, decision TEXT, files TEXT);
    CREATE TABLE IF NOT EXISTS pip_files (id TEXT PRIMARY KEY, name TEXT NOT NULL,bytes BLOB NOT NULL);
  `);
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
  const recent = (limit: number) =>
    db
      .select()
      .from(turns)
      .orderBy(desc(turns.seq))
      .limit(limit)
      .all()
      .reverse();
  async function complete(job: Job, run: Respond) {
    try {
      const answer = await run(job);
      database.transaction(() => {
        const files = answer.files?.map(({ name, bytes }) => {
          const id = crypto.randomUUID();
          db.insert(downloads)
            .values({ id, name, bytes: Buffer.from(bytes) })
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
          .where(eq(turns.id, job.id))
          .run();
      })();
    } catch {
      db.update(turns)
        .set({
          body: "Pip konnte die Anfrage nicht abschließen. Bitte erneut versuchen.",
          status: "error",
        })
        .where(eq(turns.id, job.id))
        .run();
    }
  }
  return async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && pathname === "/api/pip") {
      const messages = recent(50).flatMap((row) => [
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
      ]);
      return Response.json({ enabled: !!respond, messages });
    }
    const file = /^\/api\/pip\/files\/([a-f0-9-]+)$/.exec(pathname);
    if (request.method === "GET" && file) {
      const found = db
        .select()
        .from(downloads)
        .where(eq(downloads.id, file[1]))
        .get();
      if (!found) return error(404, "Datei nicht gefunden.");
      return new Response(new Uint8Array(found.bytes), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": 'attachment; filename="' + found.name + '"',
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (request.method !== "POST") return error(405, "Nicht unterstützt.");
    if (request.headers.get("x-kinly") !== "pip")
      return error(403, "Ungültige Anfrage.");
    const body = await request.json().catch(() => null);
    if (pathname === "/api/pip") {
      if (!respond) return error(503, "Für Pip fehlt der API-Schlüssel.");
      const parsed = v.safeParse(submit, body);
      if (!parsed.success)
        return error(400, "Bitte Nachricht und Datum prüfen.");
      const input = parsed.output;
      const duplicate = db
        .select()
        .from(turns)
        .where(eq(turns.id, input.id))
        .get();
      if (duplicate)
        return duplicate.message === input.message &&
          duplicate.day === input.day
          ? accepted()
          : error(409, "Anfrage bereits vergeben.");
      if (db.select().from(turns).where(eq(turns.status, "pending")).get())
        return error(409, "Pip bearbeitet gerade eine Anfrage.");
      const history = JSON.stringify(
        recent(6).map((t) => ({
          user: t.message,
          answer: t.body.slice(0, 1200),
          proposal: t.change?.summary,
          state: t.decision,
        })),
      );
      db.insert(turns).values(input).run();
      void complete({ ...input, history }, respond);
      return accepted();
    }
    const decision = /^\/api\/pip\/([a-f0-9-]+)\/decision$/.exec(pathname);
    if (!decision) return error(404, "Nicht gefunden.");
    const parsed = v.safeParse(v.object({ confirm: v.boolean() }), body);
    if (!parsed.success) return error(400, "Ungültige Entscheidung.");
    const confirm = parsed.output.confirm;
    // Claim exactly once, before awaiting Google. Never accept edits from the client here.
    const row = db
      .update(turns)
      .set({ decision: confirm ? "applying" : "cancelled" })
      .where(and(eq(turns.id, decision[1]), eq(turns.decision, "pending")))
      .returning()
      .get();
    if (!row?.change)
      return error(409, "Dieser Vorschlag ist nicht mehr offen.");
    if (confirm) {
      const ok = await apply(services, row.change).catch(() => false);
      db.update(turns)
        .set({ decision: ok ? "confirmed" : "failed" })
        .where(eq(turns.id, row.id))
        .run();
      if (!ok)
        return error(
          409,
          "Bitte zuerst den aktuellen Stand prüfen. Die Änderung konnte nicht bestätigt werden.",
        );
    }
    return Response.json({ ok: true });
  };
}
