import { dataDir } from "./data-dir.ts";
import { httpHandler } from "./http.ts";
import { authentication, authConfig } from "./auth.ts";
import { Database } from "bun:sqlite";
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
const dir = dataDir(local);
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
const handle = httpHandler({
  origin: config.origin,
  local,
  files,
  index,
  api,
  signedIn: async (request) =>
    !!(await auth.api.getSession({ headers: request.headers })),
});
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(Bun.env.PORT ?? 3000),
  maxRequestBodySize: 65536,
  fetch(request, server) {
    return handle(request, server.requestIP(request)?.address);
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
