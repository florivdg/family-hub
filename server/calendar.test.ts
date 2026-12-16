import { expect, test } from "bun:test";
import { calendarApi } from "./calendar.ts";

const calendarId = "family@example.test";
const root =
  "https://www.googleapis.com/calendar/v3/calendars/family%40example.test/events";
const example = {
  title: "Schwimmen",
  day: "2026-03-26",
  time: "16:30",
  duration: 45,
  person: 2,
  emoji: "🤿",
  notes: "Handtuch",
};
const etag = '"123"';
const id = "abc_20260326T153000Z";
const call = (path = "", method = "GET", event?: unknown, version?: string) =>
  new Request("http://localhost/api/events" + path, {
    method,
    headers: {
      "X-Kinly": "calendar",
      ...(version ? { "If-Match": version } : {}),
    },
    body: event ? JSON.stringify(event) : undefined,
  });

test("create, read, edit, move across DST and delete one Google event", async () => {
  const requests: Request[] = [];
  const api = calendarApi(calendarId, async (url, init) => {
    requests.push(new Request(url, init));
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    const body = JSON.parse(
      typeof init.body === "string" ? init.body : await requests[0].clone().text(),
    );
    return Response.json({ ...body, id, etag });
  });
  const created = await api(call("", "POST", example));
  expect(created.status).toBe(201);
  expect(await created.json()).toEqual({
    ...example,
    startMs: Date.parse("2026-03-26T15:30Z"),
    allDay: false,
    id,
    etag,
  });
  expect(requests[0].url).toBe(root);
  expect(requests[0].method).toBe("POST");
  expect(await requests[0].clone().json()).toMatchObject({
    summary: "Schwimmen",
    description: "Handtuch",
    start: { dateTime: "2026-03-26T16:30:00+01:00", timeZone: "Europe/Berlin" },
    end: { dateTime: "2026-03-26T17:15:00+01:00" },
    extendedProperties: { private: { kinlyIcon: "🤿", kinlyPerson: "2" } },
  });
  expect(await (await api(call("/" + id))).json()).toMatchObject({
    title: example.title,
    etag,
  });
  const edit = { ...example, title: "Schwimmkurs" };
  expect(await (await api(call("/" + id, "PATCH", edit, etag))).json()).toMatchObject({
    title: edit.title,
  });
  const moved = { ...edit, day: "2026-04-02", time: "17:45" };
  expect(await (await api(call("/" + id, "PATCH", moved, etag))).json()).toMatchObject({
    ...moved,
    id,
  });
  expect(await requests[3].json()).toMatchObject({
    start: { dateTime: "2026-04-02T17:45:00+02:00" },
    end: { dateTime: "2026-04-02T18:30:00+02:00" },
  });
  expect((await api(call("/" + id, "DELETE", undefined, etag))).status).toBe(204);
  expect(requests.map((r) => r.method)).toEqual([
    "POST",
    "GET",
    "PATCH",
    "PATCH",
    "DELETE",
  ]);
  for (const request of requests.slice(2)) {
    expect(request.url).toBe(root + "/" + id);
    expect(request.headers.get("if-match")).toBe(etag);
  }
});

test("expanded event pages use local month boundaries and an exclusive all-day end", async () => {
  const pages: URLSearchParams[] = [];
  const api = calendarApi(calendarId, async (url, init) => {
    if (typeof init.body === "string")
      return Response.json({ ...JSON.parse(init.body), id, etag });
    pages.push(new URLSearchParams(url.search));
    return Response.json(
      pages.length === 1
        ? {
            items: [
              {
                id,
                etag,
                summary: "Ferien",
                start: { date: "2026-03-30" },
                end: { date: "2026-04-02" },
              },
            ],
            nextPageToken: "second",
          }
        : {
            items: [
              {
                id: "b",
                etag,
                summary: "Klavier",
                start: { dateTime: "2026-03-31T14:00:00Z" },
                end: { dateTime: "2026-03-31T14:30:00Z" },
              },
            ],
          },
    );
  });
  const result = await api(call("?day=2026-03-12"));
  const events = (await result.json()) as { duration: number }[];
  expect(pages).toHaveLength(2);
  expect(Object.fromEntries(pages[0])).toMatchObject({
    singleEvents: "true",
    timeMin: "2026-02-21T23:00:00Z",
    timeMax: "2026-04-07T22:00:00Z",
  });
  expect(pages[1].get("pageToken")).toBe("second");
  expect(events[0]).toMatchObject({ allDay: true, duration: 4320, person: -1 });
  expect(events[1]).toMatchObject({
    day: "2026-03-31",
    time: "16:00",
    duration: 30,
  });
  const moved = await api(
    call("/" + id, "PATCH", { ...events[0], day: "2026-04-01" }, etag),
  );
  expect(await moved.json()).toMatchObject({
    allDay: true,
    day: "2026-04-01",
    duration: 4320,
  });
});

test("reject malformed or unversioned writes and surface stale edits", async () => {
  let sends = 0;
  const api = calendarApi(calendarId, async () => {
    sends++;
    return new Response(null, { status: 412 });
  });
  expect(
    (await api(new Request("http://localhost/api/events", { method: "POST" }))).status,
  ).toBe(403);
  expect((await api(call("/" + id, "DELETE"))).status).toBe(428);
  expect((await api(call("/" + id, "PATCH", example, "*"))).status).toBe(428);
  expect((await api(call("?day=2026-02-31"))).status).toBe(400);
  for (const bad of [
    { title: " " },
    { duration: 0 },
    { day: "2026-03-29", time: "02:30" },
    { day: "2026-10-25", time: "02:30" },
  ])
    expect((await api(call("", "POST", { ...example, ...bad }))).status).toBe(400);
  expect(sends).toBe(0);
  expect((await api(call("/" + id, "PATCH", example, etag))).status).toBe(412);
  expect(sends).toBe(1);
});
