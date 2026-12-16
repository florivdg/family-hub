import { expect, test } from "bun:test";
import { httpHandler } from "./http.ts";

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
  expect(await (await get("/kinder")).text()).toContain("Kinly");
  expect((await get("/1.jpg")).status).toBe(401);
  expect((await get("/api/me", { host: "other.test" })).status).toBe(403);
  expect((await get("/api/me", { origin: "https://other.test" })).status).toBe(
    403,
  );
  const redirect = await get("/pip", { host: "127.0.0.1:3000" });
  expect(redirect.headers.get("location")).toBe(origin + "/pip");
  const result = await get("/api/me", { "x-forwarded-for": "192.0.2.1" });
  expect(await result.json()).toBe("127.0.0.1");
  expect(result.headers.get("cache-control")).toContain("no-store");
});
