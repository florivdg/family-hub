import { expect, test } from "bun:test";
import { localOrigin } from "./local-origin.ts";

test("local authentication uses the browser origin, independent of the internal port", () => {
  const proxy = { PORT: "45678", PORTLESS_URL: "http://kinly.localhost:1355" };
  expect(localOrigin({})).toBe("http://localhost:3000");
  expect(localOrigin({ PORT: "38941" })).toBe("http://localhost:38941");
  expect(localOrigin(proxy)).toBe(proxy.PORTLESS_URL);
  expect(localOrigin({ ...proxy, PORTLESS_PUBLIC_HTTPS: "1" })).toBe(
    "https://kinly.localhost",
  );
  expect(localOrigin({ PORTLESS_URL: "https://branch.kinly.localhost" })).toBe(
    "https://branch.kinly.localhost",
  );
  expect(() =>
    localOrigin({ PORTLESS_URL: "https://kinly.localhost.example.org" }),
  ).toThrow();
});
