import { JWT } from "google-auth-library";
import { calendarApi, eventsEndpoint } from "./calendar.ts";

function required(name: string) {
  const value = Bun.env[name];
  if (!value) throw new Error("Missing " + name);
  return value;
}
async function connection() {
  const credentials = await Bun.file(required("GOOGLE_APPLICATION_CREDENTIALS")).json();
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
  const calendarId = required("GOOGLE_CALENDAR_ID");
  async function send(url: URL, init: RequestInit) {
    const { token } = await auth.getAccessToken();
    if (!token) throw new Error("Google authentication failed");
    const headers = new Headers(init.headers);
    headers.set("Authorization", "Bearer " + token);
    return fetch(url, { ...init, headers, signal: AbortSignal.timeout(15000) });
  }
  return { calendarId, send };
}
type Send = (url: URL, init: RequestInit) => Promise<Response>;

// One retry for a short upstream outage. A lost write acknowledgement is
// ambiguous, so even POSTs that timed out must never be replayed automatically.
export async function readWithRetry(
  send: Send,
  url: URL,
  init: RequestInit,
  wait = Bun.sleep,
) {
  if (init.method && init.method !== "GET") return send(url, init);
  try {
    const result = await send(url, init);
    if (![429, 500, 502, 503, 504].includes(result.status)) return result;
    if (result.headers.has("retry-after")) return result;
    await result.body?.cancel();
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  await wait(500 + Math.floor(Math.random() * 500));
  return send(url, init);
}
export async function google() {
  const { calendarId, send } = await connection();
  return calendarApi(calendarId, (url, init) => readWithRetry(send, url, init));
}
export async function checkAccess(calendarId: string, send: Send) {
  const url = new URL(eventsEndpoint(calendarId));
  url.search = new URLSearchParams({ maxResults: "1", fields: "accessRole" }).toString();
  const result = await readWithRetry(send, url, { method: "GET" });
  if (!result.ok) throw new Error("Calendar unavailable");
  const { accessRole } = (await result.json()) as { accessRole?: string };
  return accessRole === "writer" || accessRole === "owner";
}
if (import.meta.main) {
  try {
    const { calendarId, send } = await connection();
    if (!(await checkAccess(calendarId, send))) throw new Error();
    console.log("Kalender erreichbar. Lese- und Schreibberechtigung vorhanden.");
  } catch {
    console.error(
      "Kalenderzugriff fehlt. Dienstkonto, Calendar API, Kalender-ID und Freigabe „Termine ändern“ prüfen.",
    );
    process.exitCode = 1;
  }
}
