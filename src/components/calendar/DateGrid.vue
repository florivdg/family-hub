<script setup lang="ts">
import { computed } from "vue";
import { today } from "@/stores/clock";
import { dateLabel, personColor } from "@/utils/calendarDisplay";
import type { CalendarEvent } from "@/composables/useCalendar";
const props = defineProps<{
  days: string[];
  day: string;
  events: (date: string) => CalendarEvent[];
}>();
defineEmits<{ pick: [date: string] }>();
const cells = computed(() =>
  props.days.map((date) => {
    const list = props.events(date);
    return {
      date,
      count: list.length,
      colors: list.slice(0, 3).map((i) => personColor(i.person)),
    };
  }),
);
</script>
<template>
  <div class="date-grid">
    <span v-for="name in ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']" :key="name">{{
      name
    }}</span>
    <button
      v-for="{ date, count, colors } in cells"
      :key="date"
      :aria-pressed="day === date"
      :aria-current="date === today ? 'date' : undefined"
      :aria-label="
        dateLabel(date) + ', ' + count + (count === 1 ? ' Termin' : ' Termine')
      "
      :class="{
        outside: days.length > 7 && date.slice(0, 7) !== day.slice(0, 7),
      }"
      @click="$emit('pick', date)"
    >
      {{ Number(date.slice(-2)) }}
      <span aria-hidden="true"
        ><i v-for="(color, n) in colors" :key="n" :style="{ background: color }"
      /></span>
    </button>
  </div>
</template>
<style scoped>
.date-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  text-align: center;
  row-gap: 4px;
  padding-block: 6px 16px;
}
.date-grid > span {
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}
button {
  flex-direction: column;
  justify-self: center;
  gap: 4px;
  height: 46px;
  width: min(100%, 44px);
  border-radius: 16px;
  font-size: 16px;
  font-weight: 650;
  padding-top: 5px;
}
button[aria-current] {
  background: var(--tint);
  color: var(--accent);
}
button[aria-pressed="true"] {
  background: var(--accent);
  color: var(--contrast);
}
button span {
  display: flex;
  gap: 3px;
  height: 5px;
}
i {
  border-radius: 50%;
  width: 5px;
}
button[aria-pressed="true"] i {
  background: currentColor !important;
}
.outside {
  color: var(--muted);
  font-weight: 400;
}
</style>
