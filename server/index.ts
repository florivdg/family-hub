import { createHash, timingSafeEqual } from "node:crypto";
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { householdApi } from "./household.ts";
import { localCalendar } from "./local-calendar.ts";
import { pipApi } from "./pip/api.ts";
import { JWT } from "google-auth-library";
import { calendarApi } from "./calendar.ts";

function required(name: string) {
  const value = Bun.env[name];
  if (!value) throw new Error("Missing " + name);
  return value;
}
async function google() {
  const credentials = await Bun.file(
    required("GOOGLE_APPLICATION_CREDENTIALS"),
  ).json();
  if (
    credentials.type !== "service_account" ||
    !credentials.client_email ||
    !credentials.private_key
  )
    throw new Error("Expected Google service account credentials");
  const auth = new JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ["https://www.googleapis.com/auth/calendar.events"],
  });
  return calendarApi(required("GOOGLE_CALENDAR_ID"), async (url, init) => {
    const { token } = await auth.getAccessToken();
    if (!token) throw new Error("Google authentication failed");
    const headers = new Headers(init.headers);
    headers.set("Authorization", "Bearer " + token);
    return fetch(url, { ...init, headers, signal: AbortSignal.timeout(15000) });
  });
}

const local = Bun.argv.includes("--local");
const dir = join(
  Bun.env.KINLY_DATA_DIR || ".kinly",
  local ? "local" : "family",
);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const database = new Database(join(dir, "kinly.sqlite"), { create: true });
database.run("PRAGMA journal_mode = WAL");
database.run("PRAGMA busy_timeout = 5000");
const calendar = local ? localCalendar(database) : await google();
const household = householdApi(database);
const services = { calendar, household };
const agent = Bun.env.ANTHROPIC_API_KEY
  ? await (
      await import("./pip/agent.ts")
    ).startPip(services, join(dir, "flue.sqlite"))
  : undefined;
const pip = pipApi(database, services, agent?.respond);
const digest = (s: string) => createHash("sha256").update(s).digest();
const login = local
  ? null
  : digest(
      "Basic " +
        Buffer.from("kinly:" + required("KINLY_PASSWORD")).toString("base64"),
    );
const files = new Set([
  ...new Bun.Glob("**/*").scanSync({ cwd: "dist", onlyFiles: true }),
]);
const index = (await Bun.file("dist/index.html").text()).replace(
  "<html ",
  local ? '<html data-calendar="local" ' : '<html data-calendar="google" ',
);
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(Bun.env.PORT ?? 3000),
  maxRequestBodySize: 65536,
  async fetch(request, server) {
    if (local) {
      const host = request.headers.get("host");
      if (
        !["127.0.0.1:" + server.port, "localhost:" + server.port].includes(
          host ?? "",
        ) ||
        (request.headers.has("origin") &&
          request.headers.get("origin") !== "http://" + host)
      )
        return new Response(null, { status: 403 });
    }
    if (
      login &&
      !timingSafeEqual(
        login,
        digest(request.headers.get("authorization") ?? ""),
      )
    )
      return new Response(null, {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="Kinly", charset="UTF-8"' },
      });
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      const handler = pathname.startsWith("/api/pip")
        ? pip
        : pathname.startsWith("/api/household")
          ? household
          : calendar;
      const response = await handler(request);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405 });
    const name = pathname.slice(1);
    if (name !== "index.html" && files.has(name))
      return new Response(Bun.file("dist/" + name));
    return new Response(index, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  },
});
console.log(
  local ? "Kinly (local test calendar)" : "Kinly",
  server.url.href,
  agent ? "Pip enabled" : "Pip disabled",
);
async function close() {
  await server.stop();
  await agent?.stop();
  database.close();
  process.exit(0);
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
