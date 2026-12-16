type Activity = { title: string; day: string; time: string; allDay?: boolean };
type Day = { key: string; name: string; events: Activity[] };

const berlin = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  minute: "2-digit",
});

export function guideTime(server: boolean, date = new Date()) {
  return server ? berlin.format(date) : date.toTimeString().slice(0, 5);
}
function description(event: Activity, day: Day, today: string) {
  const when = day.key === today ? "heute" : day.name;
  return [event.title, when, event.allDay ? "ganztags" : event.time + " Uhr"].join(", ");
}
function upcoming(event: Activity, today: string, time: string) {
  return event.day > today || (!event.allDay && event.time >= time);
}

// The visible days and each day's activities are already in calendar order.
// Only the start of a multi-day event can be "next".
export function nextActivity(days: Day[], today: string, time: string) {
  for (const day of days) {
    if (day.key < today) continue;
    const index = day.events.findIndex(
      (event) => event.day === day.key && upcoming(event, today, time),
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
