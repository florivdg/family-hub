import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { today } from "@/stores/clock";
import { dayKey } from "@/utils/dates";
import { items } from "@/stores/items";

export function useDay() {
  const route = useRoute();
  const router = useRouter();
  const day = computed(() => {
    const value =
      route.query.datum ??
      (route.name === "Termin"
        ? items.value.find((i) => String(i.id) === route.params.id)?.day
        : null);
    return typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      dayKey(new Date(`${value}T12:00`)) === value
      ? value
      : today.value;
  });
  const queryFor = (value) => (value === today.value ? {} : { datum: value });
  function selectDay(value) {
    if (value)
      void router.push({
        path: route.name === "Termin" ? "/kalender" : route.path,
        query: {
          ...route.query,
          datum: value === today.value ? undefined : value,
        },
      });
  }
  return { day, selectDay, queryFor };
}
