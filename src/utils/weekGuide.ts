import { dayKey } from "./dates";
import type { CalendarEvent } from "@/composables/useCalendar";

type Activity = Pick<
  CalendarEvent,
  "title" | "day" | "time" | "startMs" | "duration" | "allDay"
>;
type Day = { key: string; name: string; events: Activity[] };
export type ActivityState = "past" | "ongoing" | "future" | "all-day" | "up-next";

const berlinDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" });

export function guideDay(server: boolean, date = new Date()) {
  return server ? berlinDate.format(date) : dayKey(date);
}

// Real events carry an instant so changing the device zone or crossing a
// daylight saving boundary doesn't change their length. Demo times are local.
function startsAt(event: Activity) {
  return event.startMs ?? Date.parse(event.day + "T" + event.time);
}

export function activityState(
  event: Activity,
  day: string,
  today: string,
  now: number,
): ActivityState {
  // Judge each visible day of a multi-day event separately.
  if (event.allDay) return day < today ? "past" : "all-day";
  const elapsed = now - startsAt(event);
  if (elapsed < 0) return "future";
  return elapsed < (event.duration ?? 60) * 60_000 ? "ongoing" : "past";
}

function description(event: Activity, day: Day, today: string) {
  const when = day.key === today ? "heute" : day.name;
  return [event.title, when, event.allDay ? "ganztags" : event.time + " Uhr"].join(", ");
}
function upcoming(event: Activity, today: string, now: number) {
  return event.allDay ? event.day > today : startsAt(event) > now;
}

// Only the start of a multi-day event can be "next".
export function nextActivity(days: Day[], today: string, now: number) {
  for (const day of days) {
    if (day.key < today) continue;
    const index = day.events.findIndex(
      (event) => event.day === day.key && upcoming(event, today, now),
    );
    if (index < 0) continue;
    const event = day.events[index];
    return {
      day: day.key,
      index,
      label: description(event, day, today),
    };
  }
}
