import type { Database } from "bun:sqlite";
import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import * as v from "valibot";

// Shared household state: the family members and the open task list.
// Every row carries a version; writes must name it in If-Match, so a stale
// device gets 412 instead of silently overwriting someone else's change.

export const tasks = sqliteTable("household_tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  person: integer("person").notNull().default(-1),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
  due: text("due"),
  notes: text("notes").notNull().default(""),
  version: integer("version").notNull().default(1),
});

export const households = sqliteTable("household_family", {
  id: integer("id").primaryKey(),
  members: text("members", { mode: "json" }).$type<string[]>().notNull(),
  version: integer("version").notNull(),
});

// Shown until a device saves its family for the first time (version 0).
export const defaultFamily = ["Jamie", "Alex", "Mia", "Leo"];

export type Profile = {
  person: number;
  name: string;
  role: "parent" | "child";
};
export function profiles(database: Database): Profile[] {
  const row = database
    .query<{ members: string }, []>(
      "SELECT members FROM household_family WHERE id=1",
    )
    .get();
  const names: string[] = row ? JSON.parse(row.members) : defaultFamily;
  const roles = database
    .query<{ person: number; role: Profile["role"] }, []>(
      "SELECT person,role FROM household_roles",
    )
    .all();
  return names.map((name, person) => ({
    name,
    person,
    role: roles.find((r) => r.person === person)?.role ?? "child",
  }));
}

const name = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(24));
const familyInput = v.object({
  members: v.pipe(v.array(name), v.minLength(1), v.maxLength(12)),
});
const due = v.nullable(
  v.union([v.literal(""), v.pipe(v.string(), v.isoDate())]),
);
const taskFields = {
  title: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(200)),
  person: v.pipe(v.number(), v.integer(), v.minValue(-1)),
  done: v.boolean(),
  due,
  notes: v.pipe(v.string(), v.maxLength(4000)),
};
const createInput = v.object({
  ...taskFields,
  person: v.optional(taskFields.person, -1),
  done: v.optional(taskFields.done, false),
  due: v.optional(due, null),
  notes: v.optional(taskFields.notes, ""),
});
const patchInput = v.partial(v.object(taskFields));

type Row = typeof tasks.$inferSelect;
const present = (row: Row) => ({
  id: row.id,
  title: row.title,
  person: row.person,
  done: row.done,
  ...(row.due && { due: row.due }),
  ...(row.notes && { notes: row.notes }),
  version: row.version,
});

const status = (code: number, error?: string) =>
  error
    ? Response.json({ error }, { status: code })
    : new Response(null, { status: code });

function openHousehold(database: Database) {
  database.run(`CREATE TABLE IF NOT EXISTS household_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    person INTEGER NOT NULL DEFAULT -1,
    done INTEGER NOT NULL DEFAULT 0,
    due TEXT,
    notes TEXT NOT NULL DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1
  )`);
  database.run(`CREATE TABLE IF NOT EXISTS household_family (
    id INTEGER PRIMARY KEY,
    members TEXT NOT NULL,
    version INTEGER NOT NULL
  )`);
  // Legacy family slots 0 and 1 belong to the parents. New profiles are
  // children. Renames never change roles or the IDs used by Google.
  database.exec(`CREATE TABLE IF NOT EXISTS household_roles (
    person INTEGER PRIMARY KEY,role TEXT NOT NULL CHECK(role IN ('parent','child'))
  )`);
  const seed = database.prepare(
    "INSERT OR IGNORE INTO household_roles(person,role) VALUES (?,?)",
  );
  for (const p of profiles(database))
    seed.run(p.person, p.person < 2 ? "parent" : "child");
  const db = drizzle({ client: database });

  const family = () => {
    const row = db.select().from(households).where(eq(households.id, 1)).get();
    return row
      ? { members: row.members, version: row.version }
      : { members: defaultFamily, version: 0 };
  };
  return {
    db,
    seed,
    family,
    snapshot: () => {
      const current = family();
      return {
        family: current.members,
        familyVersion: current.version,
        roles: profiles(database).map((p) => p.role),
        tasks: db
          .select()
          .from(tasks)
          .orderBy(asc(tasks.id))
          .all()
          .map(present),
      };
    },
    assignable: (person: number | undefined) =>
      person === undefined || person < family().members.length,
  };
}
type Household = ReturnType<typeof openHousehold>;

function updateFamily(
  { db, seed, family }: Household,
  body: unknown,
  version: number,
) {
  if (!Number.isInteger(version)) return status(428);
  const parsed = v.safeParse(familyInput, body);
  if (!parsed.success) return status(400, "Bitte Namen prüfen.");
  const members = parsed.output.members;
  // Members are addressed by index from tasks and events: once shared,
  // the family never shrinks.
  if (version === family().version && members.length < family().members.length)
    return status(400, "Familienmitglieder können nicht entfernt werden.");
  const changed = db.$client.transaction(() => {
    if (version === 0)
      return db
        .insert(households)
        .values({ id: 1, members, version: 1 })
        .onConflictDoNothing()
        .returning()
        .get();
    return db
      .update(households)
      .set({ members, version: version + 1 })
      .where(and(eq(households.id, 1), eq(households.version, version)))
      .returning()
      .get();
  })();
  if (!changed) return Response.json(family(), { status: 412 });
  for (let i = 0; i < changed.members.length; i++) seed.run(i, "child");
  return Response.json({
    members: changed.members,
    version: changed.version,
  });
}

function createTask({ db, assignable }: Household, body: unknown) {
  const parsed = v.safeParse(createInput, body);
  if (!parsed.success || !assignable(parsed.output.person))
    return status(400, "Bitte Aufgabe prüfen.");
  const { due, ...fields } = parsed.output;
  const row = db
    .insert(tasks)
    .values({ ...fields, due: due || null })
    .returning()
    .get();
  return Response.json(present(row), { status: 201 });
}

function updateTask(
  { db, assignable }: Household,
  id: string,
  method: string,
  version: number,
  body: unknown,
) {
  const where = (current: number) =>
    and(eq(tasks.id, Number(id)), eq(tasks.version, current));
  const conflict = () => {
    const row = db
      .select()
      .from(tasks)
      .where(eq(tasks.id, Number(id)))
      .get();
    return row ? Response.json(present(row), { status: 412 }) : status(404);
  };
  if (method === "DELETE") {
    const removed = db.delete(tasks).where(where(version)).returning().get();
    return removed ? status(204) : conflict();
  }
  if (method !== "PATCH") return status(405);
  const parsed = v.safeParse(patchInput, body);
  if (!parsed.success || !assignable(parsed.output.person))
    return status(400, "Bitte Aufgabe prüfen.");
  const { due: nextDue, ...changes } = parsed.output;
  const row = db
    .update(tasks)
    .set({
      ...changes,
      ...(nextDue !== undefined && { due: nextDue || null }),
      version: version + 1,
    })
    .where(where(version))
    .returning()
    .get();
  return row ? Response.json(present(row)) : conflict();
}
export function householdApi(database: Database) {
  const store = openHousehold(database);
  const { family, snapshot } = store;
  function write(rest: string, method: string, body: unknown, version: number) {
    if (rest === "/family")
      return method === "PUT"
        ? updateFamily(store, body, version)
        : status(405);
    if (rest === "/tasks")
      return method === "POST" ? createTask(store, body) : status(405);
    const id = /^\/tasks\/(\d+)$/.exec(rest)?.[1];
    if (!id) return status(404);
    if (!Number.isInteger(version)) return status(428);
    return updateTask(store, id, method, version, body);
  }
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    if (!path.startsWith("/api/household")) return status(404);
    const rest = path.slice("/api/household".length);

    if (["GET", "HEAD"].includes(request.method)) {
      if (rest === "") return Response.json(snapshot());
      if (rest === "/family") return Response.json(family());
      return status(404);
    }
    if (request.headers.get("X-Kinly") !== "household") return status(403);

    const match = request.headers.get("If-Match");
    const version = match === null ? NaN : Number(match.replace(/"/g, ""));
    let body: unknown;
    if (["POST", "PATCH", "PUT"].includes(request.method)) {
      try {
        body = await request.json();
      } catch {
        return status(400, "Ungültige Anfrage.");
      }
    }

    return write(rest, request.method, body, version);
  };
}
