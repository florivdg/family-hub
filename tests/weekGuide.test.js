import { expect, test } from "bun:test";
import { activityState, guideDay, nextActivity } from "@/utils/weekGuide";

const today = "2026-12-16";
const tomorrow = "2026-12-17";
const trip = { title: "Ferien", day: today, allDay: true, time: "00:00" };
const days = [
  {
    key: "2026-12-15",
    name: "Dienstag",
    events: [{ title: "Gestern", day: "2026-12-15", time: "22:30" }],
  },
  {
    key: today,
    name: "Mittwoch",
    events: [
      trip,
      { title: "Kita", day: today, time: "08:00" },
      { title: "Turnen", day: today, time: "15:30" },
    ],
  },
  {
    key: tomorrow,
    name: "Donnerstag",
    events: [trip, { title: "Reiten", day: tomorrow, time: "10:00" }],
  },
];

const at = (time, date = today) => Date.parse(date + "T" + time);

test("the star moves on as soon as the next activity begins", () => {
  expect(nextActivity(days, today, at("07:59"))?.index).toBe(1);
  expect(nextActivity(days, today, at("08:00"))).toEqual({
    day: today,
    index: 2,
    label: "Turnen, heute, 15:30 Uhr",
  });
  expect(nextActivity(days, today, at("15:30"))?.label).toBe(
    "Reiten, Donnerstag, 10:00 Uhr",
  );
  expect(nextActivity(days, tomorrow, at("10:01", tomorrow))).toBeUndefined();
  expect(nextActivity([], today, at("07:00"))).toBeUndefined();
  expect(nextActivity(days, "2026-12-15", at("23:00", "2026-12-15"))?.label).toBe(
    "Ferien, Mittwoch, ganztags",
  );
});

test("finished activities dim at their end, with an hour for untimed demo lengths", () => {
  const event = { ...days[1].events[1], duration: 45 };
  const state = (time) => activityState(event, today, today, at(time));
  expect(state("07:59")).toBe("future");
  expect(state("08:00")).toBe("ongoing");
  expect(state("08:44")).toBe("ongoing");
  expect(state("08:45")).toBe("past");
  expect(activityState(days[1].events[1], today, today, at("08:59"))).toBe("ongoing");
  expect(activityState(days[1].events[1], today, today, at("09:00"))).toBe("past");
});

test("multi-day activities dim per day and overnight activities keep their end time", () => {
  const midnight = at("00:00", tomorrow);
  expect(activityState(trip, today, tomorrow, midnight)).toBe("past");
  expect(activityState(trip, tomorrow, tomorrow, midnight)).toBe("all-day");
  const event = { day: today, title: "Rückfahrt", time: "23:45", duration: 30 };
  expect(activityState(event, today, tomorrow, midnight)).toBe("ongoing");
  expect(activityState(event, today, tomorrow, at("00:15", tomorrow))).toBe("past");
});

test("shared events use Berlin dates and elapsed minutes even when clocks change", () => {
  expect(guideDay(true, new Date("2026-12-16T23:15Z"))).toBe(tomorrow);
  expect(guideDay(true, new Date("2026-06-16T22:15Z"))).toBe("2026-06-17");
  const day = "2026-03-29";
  const event = {
    title: "Fahrt",
    day,
    time: "01:45",
    startMs: Date.parse(day + "T00:45Z"),
    duration: 30,
  };
  expect(activityState(event, day, day, Date.parse(day + "T01:14Z"))).toBe("ongoing");
  expect(activityState(event, day, day, Date.parse(day + "T01:15Z"))).toBe("past");
});
