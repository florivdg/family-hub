<script setup>
import { eventIcons } from "@/utils/calendarDisplay";
defineProps({ item: Object, remote: Boolean });
defineEmits(["change"]);
</script>
<template>
  <div class="choices">
    <button
      v-for="icon in eventIcons"
      :key="icon"
      type="button"
      :class="{ selected: item.emoji === icon }"
      @click="item.emoji = icon"
    >
      {{ icon }}
    </button>
  </div>
  <label
    >Datum<input
      type="date"
      required
      :value="item.day"
      @change="$emit('change', $event, 'day')"
  /></label>
  <label v-if="!item.allDay"
    >Uhrzeit<input
      type="time"
      required
      :value="item.time"
      @change="$emit('change', $event, 'time')"
  /></label>
  <label v-if="remote && !item.allDay"
    >Dauer in Minuten<input
      type="number"
      min="1"
      max="525600"
      required
      v-model.number="item.duration"
  /></label>
  <label v-if="remote" class="row"
    >Ganztägig<input
      type="checkbox"
      v-model="item.allDay"
      @change="item.duration = item.allDay ? 1440 : 60"
  /></label>
</template>
