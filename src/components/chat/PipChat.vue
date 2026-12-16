<script setup>
import { ref, computed, watchPostEffect } from "vue";
import { useRoute } from "vue-router";
import { ArrowRight, ArrowLeft, Expand } from "@lucide/vue";
import ChatComposer from "./ChatComposer.vue";
import PipMascot from "./PipMascot.vue";
import { useDay } from "@/composables/useDay";
import { messages, send } from "@/stores/chat";
import { family } from "@/stores/family";
import { items } from "@/stores/items";
import { detail } from "@/router/navigation";
import { clock } from "@/utils/dates";
defineProps({ compact: Boolean });
const route = useRoute();
const { day } = useDay();
const prompts = computed(
  () =>
    ({
      Kalender: ["Tagesplan", "Morgen"],
      Aufgaben: ["Offene Aufgaben", "Tagesplan"],
    })[route.name] ?? ["Tagesplan", "Offene Aufgaben", "Abendessen"],
);
const thread = ref();
watchPostEffect(() => {
  if (thread.value && messages.value.length)
    thread.value.scrollTop = thread.value.scrollHeight;
});
</script>
<template>
  <section class="conversation">
    <div class="chat-head">
      <RouterLink
        :to="compact ? '/pip' : '/'"
        :aria-label="compact ? 'Chat vergrößern' : 'Zur Startseite'"
        class="circle"
        ><Expand v-if="compact" /><ArrowLeft v-else
      /></RouterLink>
      <PipMascot @click="thread.scrollTop = thread.scrollHeight" />
      <h2>Pip</h2>
    </div>
    <div class="thread" ref="thread" aria-live="polite">
      <p>Hallo {{ family[0] }}! Wie kann ich dir helfen?</p>
      <div v-for="(m, n) in messages" :key="n">
        <p :class="{ mine: m.mine }">{{ m.body }}</p>
        <div v-if="m.to" class="answer">
          <template v-for="entry in m.entries" :key="entry.id">
            <RouterLink
              v-if="items.some((i) => i.id === entry.id)"
              :to="detail(entry)"
              class="row"
              >{{ entry.emoji }} {{ entry.title }}
              <small>{{
                entry.day
                  ? entry.allDay
                    ? "Ganztags"
                    : clock(entry.time)
                  : entry.done
                    ? "Erledigt"
                    : (family[entry.person] ?? "Alle")
              }}</small></RouterLink
            >
          </template>
          <RouterLink :to="m.to" class="more"
            >{{ m.label }} <ArrowRight
          /></RouterLink>
        </div>
      </div>
    </div>
    <div class="suggestions">
      <button v-for="q in prompts" :key="q" @click="send(q, day)">
        {{ q }}
      </button>
    </div>
    <ChatComposer />
  </section>
</template>
