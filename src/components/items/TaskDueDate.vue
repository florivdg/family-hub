<script setup lang="ts">
import { useTemplateRef } from "vue";
import { CalendarDays } from "@lucide/vue";
import { today, relativeDay } from "@/stores/clock";
import { dateLabel } from "@/utils/calendarDisplay";
const due = defineModel<string>();
const dateInput = useTemplateRef<HTMLInputElement>("dateInput");
</script>
<template>
  <label class="due" :class="{ overdue: due && due < today, now: due === today }"
    ><span v-if="due"
      ><span v-if="due < today" class="sr-only">Überfällig: </span
      >{{ relativeDay(due) ?? dateLabel(due) }}</span
    ><CalendarDays v-else /><input
      ref="dateInput"
      type="date"
      v-model="due"
      aria-label="Fällig am"
      @click="dateInput?.showPicker?.()"
  /></label>
</template>
