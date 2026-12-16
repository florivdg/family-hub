<script setup>
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from "vue";
import {
  kidsWeek,
  calendarPending,
  calendarError,
} from "@/composables/useGoogleCalendar";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  UsersRound,
  X,
} from "@lucide/vue";
import { dayKey, monday, shift } from "@/utils/dates";
import { personColor } from "@/stores/family";
import { schedule, googleEvents } from "@/stores/items";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import "@fontsource-variable/nunito";

const pictures = {
  "🎒": "backpack",
  "⚽": "soccer_ball",
  "🍝": "spaghetti",
  "🎹": "musical_keyboard",
  "🚗": "automobile",
  "🎂": "birthday_cake",
  "📅": "calendar",
  "🎨": "artist_palette",
  "🧸": "teddy_bear",
  "🤿": "diving_mask",
  "📚": "books",
  "🍕": "pizza",
  "🛝": "playground_slide",
  "🍿": "popcorn",
  "🐴": "horse_face",
  "🚲": "bicycle",
  "🦒": "giraffe",
  "🥞": "pancakes",
  "🪁": "kite",
  "🍦": "soft_ice_cream",
};
const shortTitles = {
  "Kinder zur Schule bringen": "Schule",
  Fußballtraining: "Fußball",
  Familienessen: "Abendessen",
  Klavierunterricht: "Klavier",
};

const today = ref(dayKey(new Date()));
const offset = ref(0);
const props = defineProps({ wallToken: String });
const wall = props.wallToken !== undefined;
const wallError = ref("");
let active;
async function loadWall() {
  active?.abort();
  const controller = (active = new AbortController());
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("/api/wall/week?offset=" + offset.value, {
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
      headers: { Authorization: "Bearer " + props.wallToken },
    });
    if (active !== controller) return;
    if (response.status === 401) {
      googleEvents.value = [];
      wallError.value = "Der Link ist ungültig oder gesperrt.";
      return;
    }
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (active !== controller) return;
    if (today.value !== data.today) offset.value = 0;
    today.value = data.today;
    googleEvents.value = data.events.map((event, id) => ({ ...event, id }));
    wallError.value = "";
  } catch {
    if (active === controller) {
      googleEvents.value = [];
      wallError.value = "Keine Verbindung · Erneut laden";
    }
  } finally {
    clearTimeout(timeout);
    if (active === controller) calendarPending.value = false;
  }
}
if (wall)
  watch(
    offset,
    () => {
      calendarPending.value = true;
      googleEvents.value = [];
      loadWall();
    },
    { immediate: true },
  );
else
  watchEffect(() => {
    kidsWeek.value = shift(monday(today.value), offset.value * 7);
  });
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
    if (!document.hidden) loadWall();
    return;
  }
  const now = dayKey(new Date());
  if (now !== today.value) {
    today.value = now;
    offset.value = 0;
  }
}

const canExpand = ref(document.fullscreenEnabled);
const expanded = ref(false);
function syncFullscreen() {
  expanded.value = !!document.fullscreenElement;
}
async function toggleFullscreen() {
  try {
    if (expanded.value) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    canExpand.value = false;
  }
}
let timer;
onMounted(() => {
  timer = setInterval(refreshDay, 60_000);
  document.addEventListener("visibilitychange", refreshDay);
  document.addEventListener("fullscreenchange", syncFullscreen);
});
onUnmounted(() => {
  active?.abort();
  kidsWeek.value = null;
  clearInterval(timer);
  document.removeEventListener("visibilitychange", refreshDay);
  document.removeEventListener("fullscreenchange", syncFullscreen);
  if (expanded.value) document.exitFullscreen();
});
</script>

<template>
  <main class="kids-week">
    <div class="week-bar">
      <svg class="sun" viewBox="0 0 64 64" aria-hidden="true">
        <g stroke="#f6b642" stroke-width="4" stroke-linecap="round">
          <path
            v-for="i in 12"
            :key="i"
            :transform="`rotate(${i * 30} 32 32)`"
            d="M32 3v4"
          />
        </g>
        <circle cx="32" cy="32" r="20" fill="#ffda73" />
        <path
          d="M24 30v2m16-2v2m-11 5q3 4 6 0"
          fill="none"
          stroke="#674121"
          stroke-width="2.8"
          stroke-linecap="round"
        />
        <path
          d="M20 36h3m18 0h3"
          stroke="#ffa66b"
          stroke-width="4"
          stroke-linecap="round"
        />
      </svg>
      <div class="week-title">
        <h1>Unsere Woche</h1>
        <p aria-live="polite">
          {{ range.formatRange(days[0].date, days[6].date) }}
        </p>
      </div>
      <div class="week-switch">
        <button
          :disabled="wall && offset <= -4"
          aria-label="Vorherige Woche"
          @click="offset--"
        >
          <ChevronLeft />
        </button>
        <button @click="offset = 0">Heute</button>
        <button
          :disabled="wall && offset >= 4"
          aria-label="Nächste Woche"
          @click="offset++"
        >
          <ChevronRight />
        </button>
      </div>
      <button
        v-if="canExpand"
        class="tool"
        :aria-label="expanded ? 'Vollbild beenden' : 'Vollbild'"
        @click="toggleFullscreen"
      >
        <Minimize v-if="expanded" /><Maximize v-else />
      </button>
      <RouterLink
        v-if="!wall"
        class="tool"
        to="/kalender"
        aria-label="Zurück zum Kalender"
      >
        <X />
      </RouterLink>
    </div>

    <button v-if="wallError" class="pill" @click="loadWall">
      {{ wallError }}
    </button>
    <div v-else class="days">
      <section
        v-for="day in days"
        :key="day.key"
        class="day"
        :aria-current="day.key === today ? 'date' : undefined"
        :aria-label="day.name"
      >
        <h2>
          <time :datetime="day.key">
            {{ day.date.getDate() }}
            <img v-if="day.key === today" src="/pip.webp" alt="Heute" />
          </time>
          {{ day.name }}
        </h2>
        <div class="activities">
          <div
            v-for="event in day.events"
            :key="event.id"
            class="activity"
            :title="event.title"
          >
            <img
              v-if="pictures[event.emoji]"
              class="picture"
              :src="`/week/${pictures[event.emoji]}.webp`"
              alt=""
            />
            <span v-else class="picture" aria-hidden="true">{{
              event.emoji || "📅"
            }}</span>
            <strong>{{ shortTitles[event.title] ?? event.title }}</strong>
            <div class="who">
              <time :datetime="event.allDay ? event.day : event.time">{{
                event.allDay ? "Ganztags" : event.time
              }}</time>
              <UsersRound
                v-if="event.person === -1"
                role="img"
                aria-label="Alle"
              />
              <span v-else-if="wall" class="avatars"
                ><b :style="{ background: personColor(event.person) }">{{
                  event.initial
                }}</b></span
              >
              <MemberAvatar v-else :person="event.person" />
            </div>
          </div>
          <div v-if="!day.events.length" class="free">
            {{ calendarPending || calendarError ? "…" : "Frei" }}
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped src="@/assets/styles/kids-week.css"></style>
