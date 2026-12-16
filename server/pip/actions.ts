import { Temporal } from "@js-temporal/polyfill";
import * as v from "valibot";

type Handler = (request: Request) => Promise<Response>;
export type Services = { calendar: Handler; household: Handler };

type Event = {
  id: string;
  etag: string;
  day: string;
  time: string;
  allDay: boolean;
  duration: number;
  title: string;
  person: number;
  emoji: string;
  notes: string;
};
type Task = {
  id: number;
  version: number;
  title: string;
  person: number;
  due?: string;
  done: boolean;
};
type Home = { family: string[]; tasks: Task[] };
export type Change = {
  resource: "events" | "tasks";
  summary: string;
  day?: string;
  method: "POST" | "PATCH" | "DELETE";
  id?: string;
  version?: string;
  body?: object;
};
const title = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(200));
const date = v.pipe(v.string(), v.isoDate());
const person = v.optional(v.pipe(v.number(), v.integer(), v.minValue(-1)));
const action = v.picklist(["create", "update", "delete"]);
export const eventSchema = v.object({
  action,
  id: v.optional(v.pipe(v.string(), v.regex(/^[\w-]+$/))),
  title: v.optional(title),
  day: v.optional(date),
  time: v.optional(v.pipe(v.string(), v.regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/))),
  duration: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(1440)),
  ),
  allDay: v.optional(v.boolean()),
  person,
  emoji: v.optional(
    v.picklist([
      "🎒",
      "⚽",
      "🍝",
      "🎹",
      "🚗",
      "🎂",
      "📅",
      "🎨",
      "🤿",
      "📚",
      "🚲",
    ]),
  ),
});
export const taskSchema = v.object({
  action,
  id: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
  title: v.optional(title),
  due: v.optional(v.nullable(date)),
  done: v.optional(v.boolean()),
  person,
});
export const home = async (services: Services): Promise<Home> => {
  const result = await services.household(
    new Request("http://kinly/api/household"),
  );
  if (!result.ok) throw new Error("Familie nicht erreichbar");
  return (await result.json()) as Home;
};

export async function readWeek(services: Services, day: string) {
  const anchor = Temporal.PlainDate.from(day);
  const start = anchor.subtract({ days: anchor.dayOfWeek - 1 });
  const end = start.add({ days: 7 }).toString();
  const response = await services.calendar(
    new Request("http://kinly/api/events?day=" + start.toString()),
  );
  if (!response.ok) throw new Error("Kalender nicht erreichbar");
  const list = (await response.json()) as Event[];
  return {
    monday: start.toString(),
    events: list.filter(
      (e) =>
        e.day < end &&
        (e.day >= start.toString() ||
          (e.allDay &&
            Temporal.PlainDate.from(e.day)
              .add({ days: e.duration / 1440 })
              .toString() > start.toString())),
    ),
  };
}
function member(family: string[], i: number) {
  if (i === -1) return "Alle";
  if (!family[i]) throw new Error("Unbekanntes Familienmitglied");
  return family[i];
}
const label = (s: string) =>
  s.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, " ");
const describe = (e: Omit<Event, "id" | "etag">, family: string[]) =>
  "„" +
  label(e.title) +
  "“ · " +
  e.day +
  " · " +
  (e.allDay ? "ganztägig" : e.time + " Uhr (" + e.duration + " Min.)") +
  " · " +
  member(family, e.person);

function eventDuration(
  event: Pick<Event, "allDay" | "duration">,
  previous?: Event,
  requested?: number,
) {
  if (event.allDay && !previous?.allDay) return 1440;
  if (!event.allDay && previous?.allDay && !requested) return 60;
  return event.duration;
}

function eventBody(
  fields: Omit<v.InferOutput<typeof eventSchema>, "action" | "id">,
  previous?: Event,
) {
  const event = {
    person: -1,
    emoji: "📅",
    notes: "",
    allDay: false,
    duration: 60,
    ...previous,
    ...fields,
  };
  if (!event.title || !event.day || (!event.time && !event.allDay))
    throw new Error("Titel, Tag und Uhrzeit erfragen");
  Temporal.PlainDate.from(event.day);
  return {
    ...event,
    duration: eventDuration(event, previous, fields.duration),
    title: event.title,
    day: event.day,
    time: event.time ?? "00:00",
  };
}

export function planEvent(
  input: v.InferOutput<typeof eventSchema>,
  seen: Map<string, Event>,
  family: string[],
): Change {
  const { action, id, ...fields } = input;
  const previous = action !== "create" && id ? seen.get(id) : undefined;
  if (action !== "create" && !previous)
    throw new Error("Termin zuerst in dieser Anfrage nachschlagen");
  const target = {
    resource: "events" as const,
    id: previous?.id,
    version: previous?.etag,
  };
  if (action === "delete" && previous)
    return {
      ...target,
      method: "DELETE",
      day: previous.day,
      summary: "Termin löschen · " + describe(previous, family),
    };
  const body = eventBody(fields, previous);
  const summary = previous
    ? "Termin ändern · " + describe(previous, family) + " → "
    : "Termin erstellen · ";
  return {
    ...target,
    day: body.day,
    method: previous ? "PATCH" : "POST",
    body,
    summary: summary + describe(body, family),
  };
}

export function planTask(
  input: v.InferOutput<typeof taskSchema>,
  current: Home,
): Change {
  const { action, id, ...fields } = input;
  const previous =
    action === "create" ? undefined : current.tasks.find((t) => t.id === id);
  if (action !== "create" && !previous) throw new Error("Unbekannte Aufgabe");
  const target = {
    resource: "tasks" as const,
    id: previous?.id.toString(),
    version: previous?.version.toString(),
  };
  const original = previous ? "„" + label(previous.title) + "“" : "";
  if (action === "delete")
    return {
      ...target,
      method: "DELETE",
      summary: "Aufgabe löschen · " + original,
    };
  const item = { person: -1, done: false, ...previous, ...fields };
  if (!item.title) throw new Error("Titel erfragen");
  const summary =
    (previous
      ? "Aufgabe ändern · " + original + " → "
      : "Aufgabe erstellen · ") +
    "„" +
    label(item.title) +
    "“ · " +
    member(current.family, item.person) +
    " · " +
    (item.due || "ohne Frist") +
    " · " +
    (item.done ? "erledigt" : "offen");
  return {
    ...target,
    method: previous ? "PATCH" : "POST",
    body: fields,
    summary,
  };
}

export async function apply(services: Services, change: Change) {
  const calendar = change.resource === "events";
  const path = calendar ? "/api/events" : "/api/household/tasks";
  const url =
    "http://kinly" +
    path +
    (change.id ? "/" + encodeURIComponent(change.id) : "");
  const response = await (calendar ? services.calendar : services.household)(
    new Request(url, {
      method: change.method,
      headers: {
        "X-Kinly": calendar ? "calendar" : "household",
        "Content-Type": "application/json",
        ...(change.version ? { "If-Match": change.version } : {}),
      },
      body: JSON.stringify(change.body),
    }),
  );
  return response.ok;
}
