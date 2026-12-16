import { test, expect } from "bun:test";

test("logout signs out, broadcasts a random token and navigates home", async () => {
  const stored = {};
  const visited = [];
  const ownStorage = !globalThis.localStorage;
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => stored[k] ?? null,
    setItem: (k, v) => (stored[k] = v),
  };
  const ownWindow = !globalThis.window;
  if (ownWindow)
    globalThis.window = { location: { origin: "http://localhost" } };
  const location = globalThis.window.location;
  const assign = location.assign;
  const originalFetch = globalThis.fetch;
  location.assign = (url) => visited.push(url);
  try {
    let signedOut = 0;
    globalThis.fetch = async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/api/auth/sign-out")) signedOut++;
      return Response.json({ success: true });
    };
    const session = await import("@/stores/session");
    session.currentParent.value = {
      id: "p",
      name: "A",
      email: "a@example.test",
      person: 1,
      twoFactorEnabled: false,
    };
    await session.logout();
    expect(signedOut).toBe(1);
    expect(session.currentParent.value).toBeNull();
    expect(visited).toEqual(["/"]);
    const first = stored["kinly-auth-change"];
    expect(first).toMatch(/^[0-9a-f]{24}$/);
    session.broadcastAuthChange();
    expect(stored["kinly-auth-change"]).not.toBe(first);
    expect(session.authMessage({ code: "INVALID_CODE" })).toBe(
      "Der Code stimmt nicht.",
    );
  } finally {
    location.assign = assign;
    globalThis.fetch = originalFetch;
    if (ownWindow) delete globalThis.window;
    if (ownStorage) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});
