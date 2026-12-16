<script setup>
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ChevronLeft, ChevronRight, Plus } from "@lucide/vue";
import { family, personColor } from "@/stores/family";
import { moveEvent, googleCalendar } from "@/stores/items";
import { useEventWrite } from "@/composables/useGoogleCalendar";
import { today, dateLabel } from "@/utils/dates";
import { useCalendar } from "@/composables/useCalendar";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
const route = useRoute();
const {
  mode,
  day,
  selectDay,
  person,
  days,
  heading,
  move,
  events,
  update,
  link,
  create,
} = useCalendar();
const dragged = ref(null);
const { write } = useEventWrite();
const timelineDays = computed(() =>
  mode.value === "Woche" ? days.value : [day.value],
);
const allDay = (d) => events(d).filter((i) => i.allDay);
const hasAllDay = computed(() =>
  timelineDays.value.some((d) => allDay(d).length),
);
function drop(d, time) {
  const i = dragged.value;
  if (!i) return;

  if (googleCalendar)
    write({ ...i, day: d, time: i.allDay ? i.time : (time ?? i.time) });
  else moveEvent(i, d, time);
  dragged.value = null;
}
const hours = Array.from(
  { length: 24 },
  (_, n) => String(n).padStart(2, "0") + ":00",
);
const timeline = ref(null);
watch(
  [timeline, mode, () => route.params.id],
  () => {
    const el = timeline.value;
    if (!el) return;
    const row =
      el.querySelector(".chosen")?.closest(".hour") ??
      el.querySelectorAll(".hour")[7];
    el.scrollTop = row.offsetTop - (mode.value === "Woche" ? 45 : 0);
  },
  { flush: "post" },
);
</script>
<template>
  <article>
    <div class="calendar-tools">
      <div class="segments">
        <button
          v-for="v in ['Tag', 'Woche', 'Monat']"
          :key="v"
          :class="{ selected: v === mode }"
          @click="update({ ansicht: v })"
        >
          {{ v }}
        </button>
      </div>
      <div class="filters">
        <button
          :class="{ selected: person === null }"
          @click="update({ person: undefined })"
        >
          Alle
        </button>
        <button
          v-for="(p, n) in family"
          :key="n"
          :class="{ selected: person === n }"
          :style="{ '--person': personColor(n) }"
          :aria-label="p"
          @click="update({ person: person === n ? undefined : n })"
        >
          <MemberAvatar :person="n" />
        </button>
      </div>
    </div>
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
        <button
          class="circle"
          aria-label="Termin hinzufügen"
          @click="create(day)"
        >
          <Plus />
        </button>
      </div>
    </div>
    <div class="picker">
      <input
        type="date"
        aria-label="Datum auswählen"
        :value="day"
        @change="selectDay($event.target.value)"
      />
      <button @click="selectDay(today)">Heute</button>
    </div>

    <div v-if="mode === 'Monat'" class="month">
      <strong
        v-for="w in ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']"
        :key="w"
        >{{ w }}</strong
      >
      <div
        v-for="d in days"
        :key="d"
        class="cell"
        :class="{ faded: d.slice(0, 7) !== day.slice(0, 7) }"
        @dragover.prevent
        @drop.prevent="drop(d)"
      >
        <button
          class="daynum"
          :class="{ selected: d === today }"
          @click="update({ ansicht: 'Tag', datum: d })"
        >
          {{ Number(d.slice(-2)) }}
        </button>
        <RouterLink
          v-for="i in events(d)"
          :key="i.id"
          class="appointment"
          :style="{ '--person': personColor(i.person) }"
          :to="link(i.id, d)"
          draggable="true"
          @dragstart="dragged = i"
          @dragend="dragged = null"
          :title="i.time + ' ' + i.title"
          >{{ i.allDay ? "Ganztags" : i.time }} {{ i.title }}</RouterLink
        >
        <button class="slot" :aria-label="'Termin am ' + d" @click="create(d)">
          <Plus />
        </button>
      </div>
    </div>
    <div
      v-else
      ref="timeline"
      class="timeline"
      :class="{ week: mode === 'Woche' }"
    >
      <div class="hours" :style="{ '--cols': mode === 'Woche' ? 7 : 1 }">
        <div v-if="mode === 'Woche' || hasAllDay" class="week-head">
          <template v-if="mode === 'Woche'">
            <span /><button
              v-for="d in days"
              :key="d"
              :class="{ selected: d === today }"
              @click="update({ ansicht: 'Tag', datum: d })"
            >
              {{ dateLabel(d) }}
            </button>
          </template>
          <template v-if="hasAllDay">
            <small>Ganztags</small>
            <div
              class="cell"
              v-for="d in timelineDays"
              :key="d"
              @dragover.prevent
              @drop.prevent="drop(d)"
            >
              <RouterLink
                v-for="i in allDay(d)"
                :key="i.id"
                class="appointment"
                :style="{ '--person': personColor(i.person) }"
                :to="link(i.id, d)"
                draggable="true"
                @dragstart="dragged = i"
                @dragend="dragged = null"
              >
                {{ i.emoji }} {{ i.title }}
              </RouterLink>
            </div>
          </template>
        </div>
        <div v-for="h in hours" :key="h" class="hour">
          <small>{{ h }}</small>
          <div
            v-for="d in timelineDays"
            :key="d"
            class="cell"
            @dragover.prevent
            @drop.prevent="drop(d, h)"
          >
            <RouterLink
              v-for="i in events(d).filter(
                (i) => !i.allDay && i.time.slice(0, 2) === h.slice(0, 2),
              )"
              :key="i.id"
              class="appointment"
              :class="{ chosen: route.params.id === String(i.id) }"
              :style="{ '--person': personColor(i.person) }"
              :to="link(i.id, d)"
              draggable="true"
              @dragstart="dragged = i"
              @dragend="dragged = null"
            >
              {{ i.emoji }} {{ i.time }} · {{ i.title
              }}<MemberAvatar v-if="mode === 'Tag'" :person="i.person" />
            </RouterLink>
            <button
              class="slot"
              :aria-label="`Termin am ${d} um ${h}`"
              @click="create(d, h)"
            >
              <Plus />
            </button>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>
