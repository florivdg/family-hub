import { expect, test } from "bun:test";
import { httpHandler, parseTrustedProxies } from "./http.ts";

test("the local HTTP server enforces the app origin, protects photos and forwards only the socket IP", async () => {
  const origin = "http://localhost:3000";
  const handle = httpHandler({
    origin,
    local: true,
    files: new Set(),
    index: "<html>Kinly</html>",
    signedIn: async () => false,
    api: async (req) => Response.json(req.headers.get("x-forwarded-for")),
  });
  const get = (path: string, headers: Record<string, string> = {}) =>
    handle(
      new Request(origin + path, {
        headers: { host: "localhost:3000", ...headers },
      }),
      "127.0.0.1",
    );
  const page = await get("/kinder");
  expect(await page.text()).toContain("Kinly");
  const policy = page.headers.get("content-security-policy");
  expect(policy).toContain("script-src 'self';");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(page.headers.get("referrer-policy")).toBe("no-referrer");
  expect((await get("/1.jpg")).status).toBe(401);
  expect((await get("/api/me", { host: "other.test" })).status).toBe(403);
  expect((await get("/api/me", { origin: "https://other.test" })).status).toBe(403);
  const redirect = await get("/pip", { host: "127.0.0.1:3000" });
  expect(redirect.headers.get("location")).toBe(origin + "/pip");
  expect(redirect.headers.get("x-content-type-options")).toBe("nosniff");
  const result = await get("/api/me", { "x-forwarded-for": "192.0.2.1" });
  expect(await result.json()).toBe("127.0.0.1");
  expect(result.headers.get("cache-control")).toContain("no-store");
});

test("only hashed assets are cached, a missing one never is", async () => {
  const origin = "https://kinly.example.com";
  const handle = httpHandler({
    origin,
    local: false,
    files: new Set(["assets/app-1a2b.js", "theme.js"]),
    index: "<html>Kinly</html>",
    signedIn: async () => false,
    api: async () => new Response(),
  });
  const cache = async (path: string) =>
    (await handle(new Request(origin + path))).headers.get("cache-control");
  expect(await cache("/assets/app-1a2b.js")).toContain("immutable");
  expect(await cache("/theme.js")).toBe("no-cache");
  expect(await cache("/assets/old-9f9f.js")).toBe("no-store");
});

test("behind a proxy only the configured proxy may supply the client IP", async () => {
  const origin = "https://kinly.example.com";
  const handle = httpHandler({
    origin,
    local: false,
    files: new Set(),
    index: "<html>Kinly</html>",
    signedIn: async () => false,
    api: async (req) => Response.json(req.headers.get("x-forwarded-for")),
    trustedProxies: parseTrustedProxies(" 192.0.2.7 ,, 172.16.0.0/12"),
  });
  const ip = async (socket: string, forwarded?: string) =>
    (
      await handle(
        new Request(origin + "/api/me", {
          headers: forwarded ? { "x-forwarded-for": forwarded } : {},
        }),
        socket,
      )
    ).json();
  // Traefik is the peer: use the entry it appended, never a client-sent one.
  expect(await ip("::ffff:172.30.0.2", "6.6.6.6, 198.51.100.7")).toBe("198.51.100.7");
  expect(await ip("172.30.0.2", "not an ip")).toBe("172.30.0.2");
  // Anyone else (another container, a direct connection) cannot spoof it.
  expect(await ip("172.32.0.9", "198.51.100.7")).toBe("172.32.0.9");
  expect(await ip("192.0.2.7", "2001:db8::1")).toBe("2001:db8::1");
  expect(await ip("192.0.2.8", "198.51.100.7")).toBe("192.0.2.8");
  expect(await ip("::ffff:10.0.0.5")).toBe("10.0.0.5");
  for (const bad of ["traefik", "10.0.0.0/33", "10.0.0.0/", "10.0.0.0/8/8"])
    expect(() => parseTrustedProxies(bad)).toThrow();
  const page = await handle(new Request(origin + "/"), "172.30.0.2");
  expect(page.headers.get("strict-transport-security")).toContain("max-age=31536000");
});

test("/healthz answers without origin checks and reports failures", async () => {
  let up = true;
  const handle = httpHandler({
    origin: "http://localhost:3000",
    local: true,
    files: new Set(),
    index: "<html>Kinly</html>",
    signedIn: async () => false,
    api: async () => new Response(null, { status: 500 }),
    healthy: () => {
      if (!up) throw new Error("database closed");
      return true;
    },
  });
  const probe = (method = "GET") =>
    handle(
      new Request("http://127.0.0.1:3000/healthz", {
        method,
        headers: { host: "127.0.0.1:3000" },
      }),
    );
  const ok = await probe();
  expect(ok.status).toBe(200);
  expect(await ok.text()).toBe("ok\n");
  expect(ok.headers.get("cache-control")).toBe("no-store");
  expect(ok.headers.get("x-frame-options")).toBe("DENY");
  expect((await probe("POST")).status).toBe(405);
  up = false;
  expect((await probe()).status).toBe(503);
});
