import { dataDir } from "./data-dir.ts";
import { httpHandler, parseTrustedProxies } from "./http.ts";
import { authentication, authConfig } from "./auth.ts";
import { Database } from "bun:sqlite";
import { join } from "node:path";
import { householdApi } from "./household.ts";
import { localCalendar } from "./local-calendar.ts";
import { routes } from "./routes.ts";
import { google } from "./google.ts";
import { startVite } from "./dev.ts";

const local = Bun.argv.includes("--local");
const dev = local && Bun.argv.includes("--dev");
const storage = dataDir(local, "server");
const { dir } = storage;
const database = new Database(join(dir, "kinly.sqlite"), { create: true });
database.run("PRAGMA journal_mode = WAL");
database.run("PRAGMA secure_delete = ON");
database.run("PRAGMA busy_timeout = 5000");
const calendar = local ? localCalendar(database) : await google();
const household = householdApi(database);
const services = { calendar, household };
const agent = Bun.env.ANTHROPIC_API_KEY
  ? (await import("./pip/agent.ts")).startPip(services, database)
  : undefined;
const config = authConfig(dir, local);
const authDb = new Database(join(dir, "auth.sqlite"), { create: true });
const auth = await authentication(authDb, config);
const api = routes(database, services, auth, agent?.respond);
const root = dev ? "public" : "dist";
const files = new Set(new Bun.Glob("**/*").scanSync({ cwd: root, onlyFiles: true }));
const index = dev
  ? ""
  : (await Bun.file("dist/index.html").text()).replace(
      "<html ",
      local ? '<html data-calendar="local" ' : '<html data-calendar="google" ',
    );
const handle = httpHandler({
  origin: config.origin,
  local,
  photoRoot: root,
  files,
  index,
  api,
  signedIn: async (request) =>
    !!(await auth.api.getSession({ headers: request.headers })),
  // Only set in the container, where Traefik is the only way in.
  trustedProxies: local ? undefined : parseTrustedProxies(Bun.env.KINLY_TRUSTED_PROXIES),
  healthy: () =>
    [database, authDb].every(
      (db) => !!db.query("SELECT count(*) AS ok FROM sqlite_schema").get(),
    ),
});
const server = Bun.serve({
  // The container sets KINLY_HOST=0.0.0.0; it publishes no port to the host.
  hostname: local ? "127.0.0.1" : Bun.env.KINLY_HOST || "127.0.0.1",
  port: dev ? 0 : Number(Bun.env.PORT ?? 3000),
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
let closing = false;
const vite = dev ? startVite(server.port!, config.origin) : undefined;
if (vite) void vite.exited.then((code) => close("Vite exit", code));
async function close(signal: string, code = 0) {
  if (closing) return;
  closing = true;
  vite?.kill();
  console.log("Kinly stopping after", signal);
  // Let running requests finish, but don't let a long Pip stream block
  // shutdown past Docker's grace period.
  const graceful = server.stop();
  const deadline = new Promise((resolve) => setTimeout(resolve, 10000));
  await Promise.race([graceful, deadline]);
  await server.stop(true);
  await agent?.stop();
  for (const db of [authDb, database]) {
    try {
      db.run("PRAGMA wal_checkpoint(TRUNCATE)");
    } catch {}
    db.close();
  }
  storage[Symbol.dispose]();
  process.exit(code);
}
process.once("SIGINT", () => void close("SIGINT"));
process.once("SIGTERM", () => void close("SIGTERM"));
