<script setup>
import { currentParent } from "@/stores/session";
import { computed } from "vue";
import { schedule, tasks } from "@/stores/items";
import { today, hour } from "@/stores/clock";
import { family } from "@/stores/family";
import { happy } from "@/stores/ui";
import PipMascot from "@/components/chat/PipMascot.vue";
import ChatComposer from "@/components/chat/ChatComposer.vue";
import AgendaPreview from "@/components/calendar/AgendaPreview.vue";
import ItemChecklist from "@/components/items/ItemChecklist.vue";
import { openChat } from "@/router/navigation";

const greeting = computed(() =>
  hour.value < 11 ? "Guten Morgen" : hour.value < 18 ? "Hallo" : "Guten Abend",
);
const count = computed(() => schedule(today.value).length);
const pending = computed(() => tasks().filter((i) => !i.done).length);
</script>
<template>
  <section class="welcome">
    <PipMascot follow-cursor :class="{ happy }" @click="openChat($router)" />
    <h1>{{ greeting }}, {{ currentParent?.name ?? family[0] }}!</h1>
    <p>
      Heute: {{ count }} {{ count === 1 ? "Termin" : "Termine" }} und
      {{ pending }} {{ pending === 1 ? "offene Aufgabe" : "offene Aufgaben" }}
    </p>
    <ChatComposer />
  </section>
  <div class="grid"><AgendaPreview /><ItemChecklist preview /></div>
</template>
