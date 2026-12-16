<script setup lang="ts">
import PhoneCalendar from "@/components/calendar/PhoneCalendar.vue";
import { usePhone } from "@/composables/usePhone";
import CalendarFilters from "@/components/calendar/CalendarFilters.vue";
import { computed, ref, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";
import { ChevronLeft, ChevronRight, Plus } from "@lucide/vue";
import { moveEvent } from "@/stores/items";
import { serverMode } from "@/config";
import { useEventWrite } from "@/composables/useGoogleCalendar";
import { today } from "@/stores/clock";
import { dateLabel } from "@/utils/calendarDisplay";
import { useCalendar, type CalendarEvent } from "@/composables/useCalendar";
import MonthGrid from "@/components/calendar/MonthGrid.vue";
import TimelineHeader from "@/components/calendar/TimelineHeader.vue";
import TimelineHours from "@/components/calendar/TimelineHours.vue";
const phone = usePhone();
const route = useRoute();
const {
  mode,
  day,
  selectDay,
  selectFromInput,
  person,
  days,
  heading,
  move,
  update,
  create,
} = useCalendar();
const dragged = ref<CalendarEvent | null>(null);
const { write } = useEventWrite();
const timelineDays = computed(() => (mode.value === "Woche" ? days.value : [day.value]));
function movedEvent(item: CalendarEvent, day: string, time?: string) {
  return { ...item, day, time: item.allDay ? item.time : (time ?? item.time) };
}
function drop(d: string, time?: string) {
  const i = dragged.value;
  if (!i) return;

  if (serverMode) void write(movedEvent(i, d, time));
  else moveEvent(i, d, time);
  dragged.value = null;
}
const timelineOffset = computed(() => (mode.value === "Woche" ? 45 : 0));
const timeline = useTemplateRef<HTMLDivElement>("timeline");
watch(
  [timeline, mode, () => route.params.id],
  () => {
    const el = timeline.value;
    if (!el) return;
    const row =
      el.querySelector(".chosen")?.closest<HTMLElement>(".hour") ??
      el.querySelectorAll<HTMLElement>(".hour")[7];
    if (row) el.scrollTop = row.offsetTop - timelineOffset.value;
  },
  { flush: "post" },
);
</script>
<template>
  <PhoneCalendar v-if="phone" />
  <article v-else>
    <CalendarFilters :mode="mode" :person="person" @update="update" />
    <div class="heading">
      <h2>{{ heading }}</h2>
      <span v-if="mode === 'Tag'" class="date">{{ dateLabel(day) }}</span>
      <div class="controls">
        <button :aria-label="'Zurück: ' + mode" @click="move(-1)">
          <ChevronLeft />
        </button>
        <button :aria-label="'Weiter: ' + mode" @click="move(1)">
          <ChevronRight />
        </button>
        <button class="circle" aria-label="Termin hinzufügen" @click="create(day)">
          <Plus />
        </button>
      </div>
    </div>
    <div class="picker">
      <input
        type="date"
        aria-label="Datum auswählen"
        :value="day"
        @change="selectFromInput"
      />
      <button @click="selectDay(today)">Heute</button>
    </div>

    <MonthGrid v-if="mode === 'Monat'" v-model:dragged="dragged" @drop="drop" />
    <div v-else ref="timeline" class="timeline" :class="{ week: mode === 'Woche' }">
      <div class="hours" :style="{ '--cols': mode === 'Woche' ? 7 : 1 }">
        <TimelineHeader
          :timeline-days="timelineDays"
          v-model:dragged="dragged"
          @drop="drop"
        />
        <TimelineHours
          :timeline-days="timelineDays"
          v-model:dragged="dragged"
          @drop="drop"
        />
      </div>
    </div>
  </article>
</template>
