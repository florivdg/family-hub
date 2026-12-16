import { test, expect } from "bun:test";
import { checkAccess, readWithRetry } from "./google.ts";

test("the preflight only asks Google for calendar permissions", async () => {
  for (const accessRole of ["reader", "writer", "owner"]) {
    const ok = await checkAccess("family@example.test", async (url, init) => {
      expect(url.pathname).toEndWith("/family%40example.test/events");
      expect(url.searchParams.get("fields")).toBe("accessRole");
      expect(init.method).toBe("GET");
      return Response.json({ accessRole });
    });
    expect(ok).toBe(accessRole !== "reader");
  }
});
test("retry transient reads once, respect throttling and never replay a write", async () => {
  const url = new URL("https://example.test/events");
  let calls = 0;
  const send = async () => new Response(null, { status: ++calls === 1 ? 503 : 200 });
  const wait = async () => {};
  expect((await readWithRetry(send, url, {}, wait)).status).toBe(200);
  expect(calls).toBe(2);
  for (const method of ["POST", "PATCH", "DELETE"]) {
    calls = 0;
    expect((await readWithRetry(send, url, { method }, wait)).status).toBe(503);
    expect(calls).toBe(1);
  }
  const limit = async () =>
    new Response(null, { status: 429, headers: { "retry-after": "30" } });
  expect(
    (
      await readWithRetry(limit, url, {}, async () => {
        throw new Error("unexpected retry");
      })
    ).status,
  ).toBe(429);
});
