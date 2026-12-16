import type { Database } from "bun:sqlite";
import { calendarApi } from "./calendar.ts";

// Explicit local rehearsal only. Keep the same request/response mapping as
// Google without sending data or switching silently when Google is offline.
export function localCalendar(db: Database) {
  db.run(
    "CREATE TABLE IF NOT EXISTS local_events (id TEXT PRIMARY KEY, payload TEXT NOT NULL)",
  );
  const all = db.query<{ payload: string }, []>("SELECT payload FROM local_events");
  const find = db.query<{ payload: string }, [string]>(
    "SELECT payload FROM local_events WHERE id=?",
  );
  function list(url: URL) {
    const min = Date.parse(url.searchParams.get("timeMin")!);
    const max = Date.parse(url.searchParams.get("timeMax")!);
    const items = all
      .all()
      .map((row) => JSON.parse(row.payload))
      .filter(
        (e) =>
          Date.parse(e.start.dateTime ?? e.start.date) < max &&
          Date.parse(e.end.dateTime ?? e.end.date) > min,
      );
    return Response.json({ items });
  }
  function body(options: RequestInit) {
    if (typeof options.body !== "string") throw new Error("Missing calendar fields");
    return JSON.parse(options.body);
  }
  return calendarApi("local", async (url, options) => {
    const target = url.pathname.split("/events/")[1];
    if (!target && !options.method) return list(url);
    if (target) {
      const row = find.get(target);
      if (!row) return new Response(null, { status: 404 });
      const old = JSON.parse(row.payload);
      if (!options.method) return Response.json(old);
      if (old.etag !== new Headers(options.headers).get("If-Match"))
        return new Response(null, { status: 412 });
    }
    if (options.method === "DELETE") {
      db.run("DELETE FROM local_events WHERE id=?", [target]);
      return new Response(null, { status: 204 });
    }
    const id = target ?? crypto.randomUUID();
    const event = {
      ...body(options),
      id,
      etag: '"' + crypto.randomUUID() + '"',
    };
    db.run("INSERT OR REPLACE INTO local_events VALUES (?,?)", [
      id,
      JSON.stringify(event),
    ]);
    return Response.json(event);
  });
}
