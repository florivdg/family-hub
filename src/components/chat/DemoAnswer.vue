<script setup>
import { ArrowRight } from "@lucide/vue";
import { family } from "@/stores/family";
import { items } from "@/stores/items";
import { detail } from "@/router/navigation";
import { clock } from "@/utils/calendarDisplay";
defineProps({ answer: { type: Object, required: true } });
const assigned = (person) => family[person] ?? "Alle";
function description(entry) {
  if (entry.day) return entry.allDay ? "Ganztags" : clock(entry.time);
  return entry.done ? "Erledigt" : assigned(entry.person);
}
</script>
<template>
  <div class="answer">
    <template v-for="entry in answer.entries" :key="entry.id">
      <RouterLink
        v-if="items.some((i) => i.id === entry.id)"
        :to="detail(entry)"
        class="row"
        >{{ entry.emoji }} {{ entry.title }}
        <small>{{ description(entry) }}</small></RouterLink
      >
    </template>
    <RouterLink :to="answer.to" class="more"
      >{{ answer.label }} <ArrowRight
    /></RouterLink>
  </div>
</template>
