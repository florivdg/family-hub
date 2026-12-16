<script setup lang="ts">
import { personColor } from "@/utils/calendarDisplay";
import { useCalendar, type CalendarEvent } from "@/composables/useCalendar";
import { computed } from "vue";
import { today } from "@/stores/clock";
import { dateLabel } from "@/utils/calendarDisplay";
const dragged = defineModel<CalendarEvent | null>("dragged", { required: true });
defineEmits<{ drop: [day: string, time?: string] }>();
const { timelineDays } = defineProps<{ timelineDays: string[] }>();
const { mode, days, events, link, update } = useCalendar();
const allDay = (d: string) => events(d).filter((i) => i.allDay);
const hasAllDay = computed(() => timelineDays.some((d) => allDay(d).length));
const showHeader = computed(() => mode.value === "Woche" || hasAllDay.value);
</script>
<template>
  <div v-if="showHeader" class="week-head">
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
        @drop.prevent="$emit('drop', d)"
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
</template>
