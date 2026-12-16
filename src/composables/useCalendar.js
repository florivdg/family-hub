import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDay } from "./useDay";
import { family } from "@/stores/family";
import { schedule } from "@/stores/items";
import { today, shift, dayKey, monday } from "@/utils/dates";
import { dateLabel } from "@/utils/calendarDisplay";
function calendarRange(day, mode, selectDay) {
  const first = () => day.value.slice(0, 8) + "01";
  function changeMonth(offset) {
    const date = new Date(first() + "T12:00");
    date.setMonth(date.getMonth() + offset);
    return dayKey(date);
  }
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
          (Date.parse(monday(shift(changeMonth(1), 6))) - Date.parse(start)) /
            86400000,
        )
      : 7;
    return Array.from({ length }, (_, i) => shift(start, i));
  });
  const dayLabels = { [today]: "Heute", [shift(today, 1)]: "Morgen" };
  const heading = computed(() => {
    if (mode.value === "Monat")
      return new Date(day.value + "T12:00").toLocaleDateString("de-DE", {
        month: "long",
        year: "numeric",
      });
    if (mode.value === "Woche")
      return `${dateLabel(days.value[0])} – ${dateLabel(days.value[6])}`;
    return dayLabels[day.value] ?? "Termine";
  });
  return { days, heading, move };
}
export function useCalendar() {
  const route = useRoute(),
    router = useRouter();
  const { day, selectDay, queryFor } = useDay();
  const mode = computed(() =>
    route.name !== "Start" && ["Woche", "Monat"].includes(route.query.ansicht)
      ? route.query.ansicht
      : "Tag",
  );
  const person = computed(() =>
    family[route.query.person] ? Number(route.query.person) : null,
  );
  const { days, heading, move } = calendarRange(day, mode, selectDay);
  function events(d) {
    return schedule(d).filter(
      (i) =>
        person.value === null || i.person === -1 || i.person === person.value,
    );
  }
  function update(query) {
    router.push({ path: "/kalender", query: { ...route.query, ...query } });
  }
  function link(id, d, zeit) {
    return {
      path: `/kalender/termin/${id}`,
      query: { ...route.query, datum: d, zeit },
    };
  }
  function create(d, time) {
    router.push(link("neu", d, time));
  }

  return {
    mode,
    day,
    selectDay,
    queryFor,
    person,
    days,
    heading,
    move,
    events,
    update,
    link,
    create,
  };
}
