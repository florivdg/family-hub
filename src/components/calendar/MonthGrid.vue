<script setup lang="ts">
import { personColor } from "@/utils/calendarDisplay";
import { useCalendar, type CalendarEvent } from "@/composables/useCalendar";
import { Plus } from "@lucide/vue";
import { today } from "@/stores/clock";
const dragged = defineModel<CalendarEvent | null>("dragged", { required: true });
defineEmits<{ drop: [day: string, time?: string] }>();
const { day, days, events, update, link, create } = useCalendar();
</script>
<template>
  <div class="month">
    <strong v-for="w in ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']" :key="w">{{
      w
    }}</strong>
    <div
      v-for="d in days"
      :key="d"
      class="cell"
      :class="{ faded: d.slice(0, 7) !== day.slice(0, 7) }"
      @dragover.prevent
      @drop.prevent="$emit('drop', d)"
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
</template>
