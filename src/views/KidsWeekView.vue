<script setup>
import { computed, onMounted, onUnmounted, ref, watchEffect } from "vue";
import {
  kidsWeek,
  calendarPending,
  calendarError,
} from "@/composables/useGoogleCalendar";
import KidsWeekBar from "@/components/calendar/KidsWeekBar.vue";
import { dayKey, monday, shift } from "@/utils/dates";
import { useWallWeek } from "@/composables/useWallWeek";
import { schedule } from "@/stores/items";
import KidsActivity from "@/components/calendar/KidsActivity.vue";
import "@fontsource-variable/nunito";

const today = ref(dayKey(new Date()));
const offset = ref(0);
const props = defineProps({ wallToken: String });
const wall = props.wallToken !== undefined;
const { wallError, stale, loadWall } = wall
  ? useWallWeek(props.wallToken, today, offset)
  : { wallError: ref(""), stale: ref(false), loadWall: () => {} };
const showWeek = computed(() => !wallError.value || stale.value);
if (!wall)
  watchEffect(() => {
    kidsWeek.value = shift(monday(today.value), offset.value * 7);
  });
const freeLabel = computed(() =>
  calendarPending.value || calendarError.value ? "…" : "Frei",
);
const days = computed(() => {
  const start = shift(monday(today.value), offset.value * 7);
  return Array.from({ length: 7 }, (_, index) => {
    const key = shift(start, index);
    const date = new Date(key + "T12:00");
    return {
      key,
      date,
      name: date.toLocaleDateString("de-DE", { weekday: "long" }),
      events: schedule(key),
      current: key === today.value,
    };
  });
});
const range = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function refreshDay() {
  if (wall) {
    if (!document.hidden) void loadWall();
    return;
  }
  const now = dayKey(new Date());
  if (now !== today.value) {
    today.value = now;
    offset.value = 0;
  }
}

let timer;
onMounted(() => {
  timer = setInterval(refreshDay, 60_000);
  document.addEventListener("visibilitychange", refreshDay);
  window.addEventListener("online", refreshDay);
});
onUnmounted(() => {
  kidsWeek.value = null;
  clearInterval(timer);
  document.removeEventListener("visibilitychange", refreshDay);
  window.removeEventListener("online", refreshDay);
});
</script>

<template>
  <main class="kids-week">
    <KidsWeekBar
      :wall="wall"
      v-model:offset="offset"
      :range-label="range.formatRange(days[0].date, days[6].date)"
    />
    <button v-if="wallError" class="pill" @click="loadWall">
      {{ wallError }}
    </button>
    <div v-if="showWeek" class="days">
      <section
        v-for="day in days"
        :key="day.key"
        class="day"
        :aria-current="day.current ? 'date' : undefined"
        :aria-label="day.name"
      >
        <h2>
          <time :datetime="day.key">
            {{ day.date.getDate() }}
            <img v-if="day.current" src="/pip.webp" alt="Heute" />
          </time>
          {{ day.name }}
        </h2>
        <div class="activities">
          <KidsActivity
            v-for="event in day.events"
            :key="event.id"
            :event="event"
            :wall="wall"
          />
          <div v-if="!day.events.length" class="free">
            {{ freeLabel }}
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped src="@/assets/styles/kids-week.css"></style>
