import { Database } from "bun:sqlite";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq, gte, lt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { officeText, type Format } from "../../server/pip/artifacts.ts";
import { filename, formats } from "./artifacts.ts";
import { extractText } from "unpdf";

const live = Bun.argv.includes("--live");
const workerTimeout = live ? 270_000 : 20_000;
if (live && !Bun.env.ANTHROPIC_API_KEY)
  throw new Error("Live mode needs ANTHROPIC_API_KEY");
const calendar = new Database(":memory:");
const db = drizzle({ client: calendar });
const events = sqliteTable("events", {
  day: text().notNull(),
  time: text().notNull(),
  title: text().notNull(),
  visible: integer().notNull(),
});
calendar.run(
  "CREATE TABLE events (day TEXT, time TEXT, title TEXT, visible INTEGER)",
);
db.insert(events)
  .values([
    { day: "2026-12-17", time: "16:00", title: "Klavier", visible: 1 },
    { day: "2026-12-15", time: "14:30", title: "Schwimmen", visible: 1 },
    { day: "2026-12-16", time: "12:00", title: "Private", visible: 0 },
    { day: "2026-12-21", time: "09:00", title: "Outside", visible: 1 },
  ])
  .run();

async function verifyDownload(
  base: URL,
  dir: string,
  token: string,
  format: Format,
) {
  const url = new URL("/" + filename(format), base);
  assert.equal((await fetch(url)).status, 401);
  const download = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(download.status, 200);
  const bytes = new Uint8Array(await download.arrayBuffer());
  const content =
    format === "pdf"
      ? (await extractText(bytes, { mergePages: true })).text
      : officeText(format, bytes);
  for (const value of ["Schwimmen", "14:30", "Klavier", "16:00"])
    assert.ok(content.includes(value), value);
  assert.doesNotMatch(content, /Private|Outside/);
  console.log("Verified", join(dir, filename(format)));
}
async function runWorker(
  engine: string,
  action: string,
  dir: string,
  token: string,
  base: URL,
) {
  const worker = Bun.spawn([engine, "pip.ts", dir, action], {
    env: {
      PATH: process.env.PATH,
      WEEK_TOKEN: token,
      WEEK_URL: new URL("/week", base).href,
      PIP_SLIDES: process.env.PIP_SLIDES,
      PIP_LIVE: live ? "1" : "0",
      ANTHROPIC_API_KEY:
        live && action === "run" ? Bun.env.ANTHROPIC_API_KEY : "offline",
    },
    stdout: "inherit",
    stderr: "inherit",
    timeout: workerTimeout,
  });
  assert.equal(await worker.exited, 0, engine + " " + action + " failed");
}
async function evaluate(engine: string) {
  const dir = await mkdtemp(join(tmpdir(), "kinly-pip-"));
  const token = crypto.randomUUID();

  let reads = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      if (request.headers.get("authorization") !== `Bearer ${token}`) {
        return new Response(null, { status: 401 });
      }
      const path = new URL(request.url).pathname;
      if (path === "/week") {
        reads++;
        return Response.json(
          db
            .select({ day: events.day, time: events.time, title: events.title })
            .from(events)
            .where(
              and(
                eq(events.visible, 1),
                gte(events.day, "2026-12-14"),
                lt(events.day, "2026-12-21"),
              ),
            )
            .orderBy(events.day, events.time)
            .all(),
        );
      }
      const format = formats.find((f) => path === "/" + filename(f));
      if (format) {
        const file = Bun.file(join(dir, filename(format)));
        return new Response(file, {
          headers: {
            "Content-Disposition": `attachment; filename="${filename(format)}"`,
          },
        });
      }
      return new Response(null, { status: 404 });
    },
  });
  try {
    console.log(engine, live ? "live" : "offline fixture", dir);

    assert.equal((await fetch(new URL("/week", server.url))).status, 401);
    await runWorker(engine, "run", dir, token, server.url);
    assert.equal(reads, 1, "Unexpected number of calendar reads");
    await runWorker(engine, "reopen", dir, token, server.url);
    assert.equal(reads, 1, "Reopening must not read the calendar again");
    for (const format of formats)
      await verifyDownload(server.url, dir, token, format);
  } finally {
    server.stop(true);
  }
}

for (const runtime of live ? ["bun"] : ["node", "bun"]) await evaluate(runtime);
calendar.close();
