import { createHash, timingSafeEqual } from "node:crypto";
import { JWT } from "google-auth-library";
import { calendarApi } from "./calendar.ts";

function required(name: string) {
  const value = Bun.env[name];
  if (!value) throw new Error("Missing " + name);
  return value;
}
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
const api = calendarApi(required("GOOGLE_CALENDAR_ID"), async (url, init) => {
  const { token } = await auth.getAccessToken();
  if (!token) throw new Error("Google authentication failed");
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  return fetch(url, { ...init, headers, signal: AbortSignal.timeout(15000) });
});

const digest = (s: string) => createHash("sha256").update(s).digest();
const login = digest(
  "Basic " +
    Buffer.from("kinly:" + required("KINLY_PASSWORD")).toString("base64"),
);
const files = new Set([
  ...new Bun.Glob("**/*").scanSync({ cwd: "dist", onlyFiles: true }),
]);
const index = (await Bun.file("dist/index.html").text()).replace(
  "<html ",
  '<html data-calendar="google" ',
);
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(Bun.env.PORT ?? 3000),
  maxRequestBodySize: 65536,
  async fetch(request) {
    if (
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
      const response = await api(request);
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
console.log("Kinly", server.url.href);
