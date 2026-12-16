<script setup>
import { computed, onMounted, onUnmounted, ref, watchEffect } from "vue";
import {
  kidsWeek,
  calendarPending,
  calendarError,
} from "@/composables/useGoogleCalendar";
import KidsWeekBar from "@/components/calendar/KidsWeekBar.vue";
import { monday, shift } from "@/utils/dates";
import { useWallWeek } from "@/composables/useWallWeek";
import { schedule } from "@/stores/items";
import KidsActivity from "@/components/calendar/KidsActivity.vue";
import WeekPip from "@/components/calendar/WeekPip.vue";
import { usePipChime } from "@/composables/usePipChime";
import { activityState, guideDay, nextActivity } from "@/utils/weekGuide";
import { serverMode } from "@/config";
import "@fontsource-variable/nunito";

const now = ref(Date.now());
const today = ref(guideDay(serverMode, new Date(now.value)));
const offset = ref(0);
const { sound, chime } = usePipChime();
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
const unavailable = computed(() => calendarPending.value || calendarError.value);
const freeLabel = computed(() => (unavailable.value ? "…" : "Frei"));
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
const next = computed(() => {
  if (offset.value || wallError.value || unavailable.value) return undefined;
  return nextActivity(days.value, today.value, now.value);
});
function state(day, index) {
  const target = next.value;
  if (target && target.day === day.key && target.index === index) return "up-next";
  return activityState(day.events[index], day.key, today.value, now.value);
}
const range = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function refreshDay() {
  now.value = Date.now();
  if (wall) {
    if (!document.hidden) void loadWall();
    return;
  }
  const date = guideDay(serverMode, new Date(now.value));
  if (date !== today.value) {
    today.value = date;
    offset.value = 0;
  }
}

let timer;
function scheduleMinute() {
  timer = setTimeout(
    () => {
      refreshDay();
      scheduleMinute();
    },
    60_000 - (Date.now() % 60_000),
  );
}
onMounted(() => {
  scheduleMinute();
  document.addEventListener("visibilitychange", refreshDay);
  window.addEventListener("online", refreshDay);
});
onUnmounted(() => {
  kidsWeek.value = null;
  clearTimeout(timer);
  document.removeEventListener("visibilitychange", refreshDay);
  window.removeEventListener("online", refreshDay);
});
</script>

<template>
  <main class="kids-week">
    <KidsWeekBar
      :wall="wall"
      v-model:offset="offset"
      v-model:sound="sound"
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
        :class="{ elapsed: day.key < today }"
        :aria-current="day.current ? 'date' : undefined"
        :aria-label="day.name"
      >
        <h2>
          <span class="date-stamp">
            <time :datetime="day.key">{{ day.date.getDate() }}</time>
            <WeekPip
              v-if="day.current"
              :next-label="next?.label"
              :weekday="day.name"
              @tap="chime"
            />
          </span>
          {{ day.name }}
        </h2>
        <div class="activities">
          <KidsActivity
            v-for="(event, index) in day.events"
            :key="event.id"
            :state="state(day, index)"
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
