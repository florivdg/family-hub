import { Temporal } from "@js-temporal/polyfill";
import * as v from "valibot";

const zone = "Europe/Berlin";
const date = v.pipe(v.string(), v.isoDate());
const fields = v.object({
  title: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(1024)),
  day: date,
  time: v.pipe(v.string(), v.isoTime()),
  duration: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(525600)),
    60,
  ),
  allDay: v.optional(v.boolean(), false),
  notes: v.optional(v.pipe(v.string(), v.maxLength(8192)), ""),
  emoji: v.optional(v.pipe(v.string(), v.maxLength(32)), "📅"),
  person: v.optional(v.pipe(v.number(), v.integer(), v.minValue(-1)), -1),
});
type When = { dateTime: string } | { date: string };
interface GoogleEvent {
  id: string;
  etag: string;
  summary?: string;
  description?: string;
  start: When;
  end: When;
  extendedProperties?: { private?: Record<string, string> };
}
const local = (day: string, time: string) =>
  Temporal.PlainDateTime.from(day + "T" + time).toZonedDateTime(zone, {
    disambiguation: "reject",
  });
const stamp = (dt: Temporal.ZonedDateTime) => ({
  dateTime: dt.toString({ timeZoneName: "never" }),
  timeZone: zone,
});

function toGoogle(input: unknown) {
  const item = v.parse(fields, input);
  const base = {
    summary: item.title,
    description: item.notes,
    extendedProperties: {
      private: { kinlyPerson: String(item.person), kinlyIcon: item.emoji },
    },
  };
  if (item.allDay) {
    const until = Temporal.PlainDate.from(item.day).add({
      days: Math.ceil(item.duration / 1440),
    });
    return {
      ...base,
      start: { date: item.day },
      end: { date: until.toString() },
    };
  }
  const start = local(item.day, item.time);
  return {
    ...base,
    start: stamp(start),
    end: stamp(start.add({ minutes: item.duration })),
  };
}

function fromGoogle(event: GoogleEvent) {
  const extra = event.extendedProperties?.private;
  const person = Number(extra?.kinlyPerson);
  const base = {
    id: event.id,
    etag: event.etag,
    title: event.summary || "Termin",
    notes: event.description ?? "",
    emoji: extra?.kinlyIcon || "📅",
    person: Number.isSafeInteger(person) && person >= 0 ? person : -1,
  };
  return { ...base, ...eventTime(event.start, event.end) };
}
function eventTime(start: When, end: When) {
  if ("date" in start && "date" in end) {
    return {
      day: start.date,
      time: "00:00",
      allDay: true,
      duration: Temporal.PlainDate.from(start.date).until(end.date).days * 1440,
    };
  }
  if ("dateTime" in start && "dateTime" in end) {
    const at = Temporal.Instant.from(start.dateTime).toZonedDateTimeISO(zone);
    const length = at
      .toInstant()
      .until(Temporal.Instant.from(end.dateTime))
      .total("minutes");
    return {
      day: at.toPlainDate().toString(),
      time: at.toPlainTime().toString({ smallestUnit: "minute" }),
      startMs: at.epochMilliseconds,
      duration: Math.max(1, Math.round(length)),
      allDay: false,
    };
  }
  throw new Error("Invalid Google event");
}

type Transport = (url: URL, init: RequestInit) => Promise<Response>;
async function list(send: Transport, url: URL, searchParams: URLSearchParams) {
  const anchor = v.parse(date, searchParams.get("day"));
  const first = Temporal.PlainDate.from(anchor).with({ day: 1 });
  const midnight = (d: Temporal.PlainDate) =>
    d.toZonedDateTime(zone).toInstant().toString();
  // Cover adjacent weeks rendered in the month grid.
  url.search = new URLSearchParams({
    timeMin: midnight(first.subtract({ days: 7 })),
    timeMax: midnight(first.add({ months: 1, days: 7 })),
    singleEvents: "true",
    orderBy: "startTime",
    timeZone: zone,
    maxResults: "250",
  }).toString();
  const events = [];
  for (;;) {
    const page = (await (await send(url, {})).json()) as {
      items?: GoogleEvent[];
      nextPageToken?: string;
    };
    events.push(...(page.items ?? []).map(fromGoogle));
    if (!page.nextPageToken) break;
    url.searchParams.set("pageToken", page.nextPageToken);
  }
  return Response.json(events);
}

export function eventsEndpoint(calendarId: string) {
  return (
    "https://www.googleapis.com/calendar/v3/calendars/" +
    encodeURIComponent(calendarId) +
    "/events"
  );
}
export function calendarApi(calendarId: string, transport: Transport) {
  const root = eventsEndpoint(calendarId);
  async function send(url: URL, init: RequestInit = {}) {
    const response = await transport(url, init);
    if (!response.ok)
      throw new Response(null, {
        status: [404, 409, 410, 412, 429].includes(response.status)
          ? response.status
          : 502,
      });
    return response;
  }
  async function write(request: Request, url: URL, id?: string) {
    const { method } = request;
    const allowed = id ? ["PATCH", "DELETE"] : ["POST"];
    if (!allowed.includes(method)) return new Response(null, { status: 405 });
    if (request.headers.get("x-kinly") !== "calendar")
      return new Response(null, { status: 403 });
    const headers = new Headers({ "Content-Type": "application/json" });
    if (id) {
      const etag = request.headers.get("if-match");
      if (!etag || !/^"[^"]+"$/.test(etag)) return new Response(null, { status: 428 });
      headers.set("If-Match", etag);
    }
    if (method === "DELETE") {
      await send(url, { method, headers });
      return new Response(null, { status: 204 });
    }
    const body = JSON.stringify(toGoogle(await request.json()));
    const result = await send(url, { method, headers, body });
    return Response.json(fromGoogle((await result.json()) as GoogleEvent), {
      status: id ? 200 : 201,
    });
  }
  return async (request: Request) => {
    try {
      const { pathname, searchParams } = new URL(request.url);
      const route = /^\/api\/events(?:\/([\w-]+))?$/.exec(pathname);
      if (!route) return new Response(null, { status: 404 });
      const id = route[1];
      const url = new URL(id ? root + "/" + id : root);
      const method = request.method;
      if (method !== "GET") return await write(request, url, id);
      if (!id) return await list(send, url, searchParams);
      return Response.json(
        fromGoogle((await (await send(url, {})).json()) as GoogleEvent),
      );
    } catch (error) {
      return calendarError(error);
    }
  };
}

function calendarError(error: unknown) {
  if (error instanceof Response) return error;
  if (
    error instanceof v.ValiError ||
    error instanceof RangeError ||
    error instanceof SyntaxError
  )
    return new Response(null, { status: 400 });
  return new Response(null, { status: 502 });
}
