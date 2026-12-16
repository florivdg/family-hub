import { relativeDay } from "@/stores/clock";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDay } from "./useDay";
import { family } from "@/stores/family";
import { schedule } from "@/stores/items";

import { shift, dayKey, monday } from "@/utils/dates";
import { dateLabel } from "@/utils/calendarDisplay";

export const calendarModes = /** @type {const} */ (["Tag", "Woche", "Monat"]);
/** @typedef {(typeof calendarModes)[number]} CalendarMode */
/** @typedef {{ ansicht?: CalendarMode, datum?: string, person?: number }} CalendarUpdate */
/**
 * @typedef {{
 *   id: string | number,
 *   day: string,
 *   time: string,
 *   startMs?: number,
 *   title: string,
 *   person: number,
 *   emoji: string,
 *   allDay?: boolean,
 *   duration?: number,
 *   initial?: string,
 * }} CalendarEvent
 */

/** @param {import("vue-router").LocationQuery["person"] | undefined} value */
export function personFromQuery(value) {
  if (typeof value !== "string" || !/^(0|[1-9]\d*)$/.test(value)) return null;
  const index = Number(value);
  return family[index] ? index : null;
}

/**
 * @param {import("vue").ComputedRef<string>} day
 * @param {import("vue").ComputedRef<CalendarMode>} mode
 * @param {(day: string) => void} selectDay
 */
function calendarRange(day, mode, selectDay) {
  const first = () => day.value.slice(0, 8) + "01";
  /** @param {number} offset */
  function changeMonth(offset) {
    const date = new Date(first() + "T12:00");
    date.setMonth(date.getMonth() + offset);
    return dayKey(date);
  }
  /** @param {number} n */
  function move(n) {
    selectDay(
      mode.value === "Monat"
        ? changeMonth(n)
        : shift(day.value, n * (mode.value === "Woche" ? 7 : 1)),
    );
  }
  const days = computed(() => {
    const month = mode.value === "Monat";
    const start = monday(month ? first() : day.value);
    const length = month
      ? Math.round(
          (Date.parse(monday(shift(changeMonth(1), 6))) - Date.parse(start)) / 86400000,
        )
      : 7;
    return Array.from({ length }, (_, i) => shift(start, i));
  });

  const heading = computed(() => {
    if (mode.value === "Monat")
      return new Date(day.value + "T12:00").toLocaleDateString("de-DE", {
        month: "long",
        year: "numeric",
      });
    if (mode.value === "Woche")
      return `${dateLabel(days.value[0])} – ${dateLabel(days.value[6])}`;
    return relativeDay(day.value) ?? "Termine";
  });
  return { days, heading, move };
}
function calendarNavigation(route) {
  const router = useRouter();
  /** @param {CalendarUpdate} query */
  function update(query) {
    return router.push({ path: "/kalender", query: { ...route.query, ...query } });
  }
  /**
   * @param {string | number} id
   * @param {string} d
   * @param {string} [zeit]
   */
  function link(id, d, zeit) {
    return {
      path: `/kalender/termin/${id}`,
      query: { ...route.query, datum: d, zeit },
    };
  }
  /**
   * @param {string} d
   * @param {string} [time]
   */
  function create(d, time) {
    return router.push(link("neu", d, time));
  }
  return { link, update, create };
}
export function useCalendar() {
  const route = useRoute();
  const { day, selectDay, queryFor } = useDay();
  const mode = computed(() =>
    route.name === "Start"
      ? "Tag"
      : (calendarModes.find((value) => value === route.query.ansicht) ?? "Tag"),
  );
  const person = computed(() => personFromQuery(route.query.person));
  const { days, heading, move } = calendarRange(day, mode, selectDay);
  /** @param {Event} event */
  function selectFromInput(event) {
    if (event.currentTarget instanceof HTMLInputElement)
      selectDay(event.currentTarget.value);
  }
  /**
   * @param {string} d
   * @returns {CalendarEvent[]}
   */
  function events(d) {
    return schedule(d).filter(
      (i) => person.value === null || i.person === -1 || i.person === person.value,
    );
  }

  return {
    mode,
    day,
    selectDay,
    selectFromInput,
    queryFor,
    person,
    days,
    heading,
    move,
    events,
    ...calendarNavigation(route),
  };
}
