import { createHash, randomBytes } from "node:crypto";
import type { Database } from "bun:sqlite";
import { Temporal } from "@js-temporal/polyfill";
import * as v from "valibot";
import { readWeek, type Services } from "./pip/actions.ts";
import { profiles } from "./household.ts";

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const deny = (status = 403) => new Response(null, { status });
function authorized(db: Database, request: Request) {
  const token = /^Bearer ([\w-]{43})$/.exec(
    request.headers.get("Authorization") ?? "",
  )?.[1];
  return (
    token &&
    db.query("SELECT 1 FROM wall_links WHERE digest=?").get(digest(token))
  );
}
async function wallWeek(db: Database, services: Services, request: Request) {
  if (request.method !== "GET") return deny(405);
  if (!authorized(db, request)) return deny(401);
  const offset = Number(new URL(request.url).searchParams.get("offset") ?? 0);
  if (!Number.isInteger(offset) || Math.abs(offset) > 4) return deny(400);
  const today = Temporal.Now.plainDateISO("Europe/Berlin");
  try {
    const { monday, events } = await readWeek(
      services,
      today.add({ weeks: offset }).toString(),
    );
    const people = profiles(db);
    // Only send what a read-only display needs. Never return event IDs,
    // notes, version tags, account data or the underlying calendar feed.
    return Response.json({
      today: today.toString(),
      monday,
      events: events.map(
        ({ title, day, time, allDay, duration, emoji, person }) => ({
          title,
          day,
          time,
          allDay,
          emoji,
          person: people[person] ? person : -1,
          duration: allDay ? duration : undefined,
          initial: people[person]?.name.slice(0, 1),
        }),
      ),
    });
  } catch {
    return deny(502);
  }
}
export function wallApi(db: Database, services: Services) {
  db.exec(`CREATE TABLE IF NOT EXISTS wall_links (
    id TEXT PRIMARY KEY, label TEXT NOT NULL, digest TEXT NOT NULL UNIQUE,
    created_by TEXT NOT NULL, created INTEGER NOT NULL)`);
  return {
    async manage(request: Request, owner: string) {
      const path = new URL(request.url).pathname;
      if (request.method === "GET" && path === "/api/walls")
        return Response.json(
          db
            .query(
              "SELECT id,label,created FROM wall_links ORDER BY created DESC",
            )
            .all(),
        );
      if (request.headers.get("X-Kinly") !== "wall") return deny();
      if (request.method === "POST" && path === "/api/walls") {
        const body = v.safeParse(
          v.object({
            label: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(60)),
          }),
          await request.json().catch(() => null),
        );
        if (!body.success) return deny(400);
        const token = randomBytes(32).toString("base64url");
        const id = crypto.randomUUID();
        db.run("INSERT INTO wall_links VALUES (?,?,?,?,?)", [
          id,
          body.output.label,
          digest(token),
          owner,
          Date.now(),
        ]);
        return Response.json({ id, token }, { status: 201 });
      }
      const match = /^\/api\/walls\/([a-f0-9-]+)$/.exec(path);
      if (request.method === "DELETE" && match) {
        db.run("DELETE FROM wall_links WHERE id=?", [match[1]]);
        return new Response(null, { status: 204 });
      }
      return deny(405);
    },
    week: (request: Request) => wallWeek(db, services, request),
  };
}
