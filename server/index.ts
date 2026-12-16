import { authentication, authConfig } from "./auth.ts";
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { householdApi } from "./household.ts";
import { localCalendar } from "./local-calendar.ts";
import { routes } from "./routes.ts";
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
const config = authConfig(dir, local);
const authDb = new Database(join(dir, "auth.sqlite"), { create: true });
const auth = await authentication(authDb, config);
const api = routes(database, services, auth, agent?.respond);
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
    const url = new URL(request.url);
    const { pathname } = url;
    if (local && request.headers.get("host") !== "localhost:" + server.port) {
      if (
        request.headers.get("host") === "127.0.0.1:" + server.port &&
        request.method === "GET"
      )
        return Response.redirect(config.origin + pathname + url.search, 307);
      return new Response(null, { status: 403 });
    }
    if (
      request.headers.has("origin") &&
      request.headers.get("origin") !== config.origin
    )
      return new Response(null, { status: 403 });
    if (pathname.startsWith("/api/")) {
      if (local)
        request.headers.set(
          "x-forwarded-for",
          server.requestIP(request)?.address ?? "127.0.0.1",
        );
      const response = await api(request);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    if (/^\/\d+\.jpg$/.test(pathname)) {
      if (!(await auth.api.getSession({ headers: request.headers })))
        return new Response(null, { status: 401 });
      if (files.has(pathname.slice(1)))
        return new Response(Bun.file("dist" + pathname), {
          headers: { "Cache-Control": "private, no-store" },
        });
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
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
      },
    });
  },
});
console.log(
  local ? "Kinly (local test calendar)" : "Kinly",
  config.origin,
  agent ? "Pip enabled" : "Pip disabled",
);
async function close() {
  await server.stop();
  await agent?.stop();
  authDb.close();
  database.close();
  process.exit(0);
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
