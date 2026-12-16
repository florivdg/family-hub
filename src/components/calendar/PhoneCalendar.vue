<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { ChevronLeft, ChevronRight, Plus, ChevronDown } from "@lucide/vue";
import { useCalendar } from "@/composables/useCalendar";
import { calendarPending, calendarError } from "@/composables/useGoogleCalendar";
import { today, relativeDay } from "@/stores/clock";
import { shift } from "@/utils/dates";
import { dateLabel } from "@/utils/calendarDisplay";
import AgendaEvent from "./AgendaEvent.vue";
import CalendarFilters from "./CalendarFilters.vue";
import DateGrid from "./DateGrid.vue";

const {
  mode,
  day,
  person,
  selectDay,
  selectFromInput,
  days,
  events,
  link,
  move,
  update,
  create,
} = useCalendar();
const dateInput = useTemplateRef<HTMLInputElement>("dateInput");
const monthLabel = computed(() =>
  new Date(day.value + "T12:00").toLocaleDateString("de-DE", {
    month: "long",
    year: "numeric",
  }),
);
const period = computed(() => (mode.value === "Monat" ? "Monat" : "Woche"));
const agenda = computed(() =>
  (mode.value === "Woche" ? days.value : [day.value]).map((date) => ({
    date,
    entries: events(date),
  })),
);
function step(n: number) {
  if (mode.value === "Tag") selectDay(shift(day.value, n * 7));
  else move(n);
}
function pick(date: string) {
  if (mode.value === "Woche") update({ ansicht: "Tag", datum: date });
  else selectDay(date);
}
const shortDate = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "short",
});
function label(date: string) {
  return (
    relativeDay(date) ??
    new Date(date + "T12:00").toLocaleDateString("de-DE", {
      weekday: "long",
    })
  );
}
</script>
<template>
  <article class="phone-calendar">
    <CalendarFilters compact :mode="mode" :person="person" @update="update" />
    <div class="period">
      <label
        >{{ monthLabel }} <ChevronDown />
        <input
          ref="dateInput"
          type="date"
          aria-label="Datum auswählen"
          :value="day"
          @click="dateInput?.showPicker?.()"
          @change="selectFromInput"
        />
      </label>
      <button class="today" @click="selectDay(today)">Heute</button>
      <button :aria-label="'Zurück: ' + period" @click="step(-1)">
        <ChevronLeft />
      </button>
      <button :aria-label="'Weiter: ' + period" @click="step(1)">
        <ChevronRight />
      </button>
    </div>
    <DateGrid :days="days" :day="day" :events="events" @pick="pick" />
    <section v-for="{ date, entries } in agenda" :key="date" class="agenda">
      <div class="heading">
        <h2>{{ label(date) }}</h2>
        <span>{{ shortDate.format(new Date(date + "T12:00")) }}</span>
        <button
          class="circle"
          :aria-label="'Termin hinzufügen am ' + dateLabel(date)"
          @click="create(date)"
        >
          <Plus />
        </button>
      </div>
      <AgendaEvent
        v-for="item in entries"
        :key="item.id"
        :event="item"
        :to="link(item.id, date)"
      />
      <p v-if="!entries.length" class="agenda-empty">
        {{
          calendarError
            ? "Kalender nicht erreichbar"
            : calendarPending
              ? "Wird geladen …"
              : "Keine Termine"
        }}
      </p>
    </section>
  </article>
</template>
