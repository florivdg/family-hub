import { expect, test } from "bun:test";
import { guideTime, nextActivity } from "@/utils/weekGuide";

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

test("Pip only points to a new start within the displayed week", () => {
  expect(nextActivity(days, today, "07:59")?.index).toBe(1);
  expect(nextActivity(days, today, "15:30")).toEqual({
    day: today,
    index: 2,
    label: "Turnen, heute, 15:30 Uhr",
  });
  expect(nextActivity(days, today, "15:31")?.label).toBe("Reiten, Donnerstag, 10:00 Uhr");
  expect(nextActivity(days, tomorrow, "10:01")).toBeUndefined();
  expect(nextActivity([], today, "07:00")).toBeUndefined();
  expect(nextActivity(days, "2026-12-15", "23:00")?.label).toBe(
    "Ferien, Mittwoch, ganztags",
  );
});

test("Pip reads the shared calendar in Berlin time through both seasons", () => {
  expect(guideTime(true, new Date("2026-12-16T23:15Z"))).toBe("00:15");
  expect(guideTime(true, new Date("2026-06-16T23:15Z"))).toBe("01:15");
});
