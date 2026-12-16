<script setup lang="ts">
import { personColor } from "@/utils/calendarDisplay";
import { useCalendar, type CalendarEvent } from "@/composables/useCalendar";
import { Plus } from "@lucide/vue";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import { useRoute } from "vue-router";
const dragged = defineModel<CalendarEvent | null>("dragged", { required: true });
defineEmits<{ drop: [day: string, time: string] }>();
const route = useRoute();
defineProps<{ timelineDays: string[] }>();
const { mode, events, link, create } = useCalendar();
function atHour(day: string, hour: string) {
  return events(day).filter((i) => !i.allDay && i.time.slice(0, 2) === hour.slice(0, 2));
}
const hours = Array.from({ length: 24 }, (_, n) => String(n).padStart(2, "0") + ":00");
</script>
<template>
  <div v-for="h in hours" :key="h" class="hour">
    <small>{{ h }}</small>
    <div
      v-for="d in timelineDays"
      :key="d"
      class="cell"
      @dragover.prevent
      @drop.prevent="$emit('drop', d, h)"
    >
      <RouterLink
        v-for="i in atHour(d, h)"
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
      <button class="slot" :aria-label="`Termin am ${d} um ${h}`" @click="create(d, h)">
        <Plus />
      </button>
    </div>
  </div>
</template>
