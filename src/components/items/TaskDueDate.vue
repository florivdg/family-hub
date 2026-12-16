<script setup>
import { CalendarDays } from "@lucide/vue";
import { dateLabel } from "@/utils/calendarDisplay";
const due = defineModel();
</script>
<template>
  <label class="due"
    ><span v-if="due">{{ dateLabel(due) }}</span
    ><CalendarDays v-else /><input
      type="date"
      v-model="due"
      aria-label="Fällig am"
      @click="$event.target.showPicker?.()"
  /></label>
</template>
