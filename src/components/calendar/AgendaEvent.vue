<script setup lang="ts">
import { clock, eventIcons } from "@/utils/calendarDisplay";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import type { RouteLocationRaw } from "vue-router";
import type { CalendarEvent } from "@/composables/useCalendar";
defineProps<{ event: CalendarEvent; to: RouteLocationRaw }>();
</script>
<template>
  <RouterLink class="row event" :to="to">
    <span class="emoji" :class="'color' + eventIcons.indexOf(event.emoji)">{{
      event.emoji
    }}</span>
    <span class="label">
      {{ event.title }}
      <small>{{ event.allDay ? "Ganztags" : clock(event.time) }}</small></span
    ><MemberAvatar :person="event.person" />
  </RouterLink>
</template>
