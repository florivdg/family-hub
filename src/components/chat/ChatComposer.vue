<script setup>
import { ref } from "vue";
import { Plus, Mic, ArrowUp } from "@lucide/vue";
import { text, send } from "@/stores/chat";
import { notify } from "@/stores/ui";
import BasePopover from "@/components/ui/BasePopover.vue";
import { openChat } from "@/router/navigation";
import { useRoute, useRouter } from "vue-router";
import { useDay } from "@/composables/useDay";
const route = useRoute(),
  router = useRouter();
const { day } = useDay();
const listening = ref(false);
function voice() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    notify("Spracheingabe ist hier nicht verfügbar.");
    return;
  }
  const mic = new Speech();
  mic.lang = "de-DE";
  mic.onresult = (e) => (text.value = e.results[0][0].transcript);
  mic.onend = () => (listening.value = false);
  mic.onerror = () => notify("Bitte prüfe den Mikrofonzugriff.");
  mic.start();
  listening.value = true;
}
function submit() {
  if (text.value.trim()) send(text.value, day.value);
  if (route.name === "Start" && !route.query.pip) openChat(router);
}
</script>
<template>
  <form class="composer" @submit.prevent="submit">
    <BasePopover trigger="circle" label="Schnell hinzufügen">
      <template #icon><Plus /></template>
      <RouterLink :to="{ path: '/kalender/termin/neu', query: { datum: day } }"
        >Termin erstellen</RouterLink
      >
      <RouterLink to="/aufgaben/neu">Aufgabe erstellen</RouterLink>
      <RouterLink to="/einkauf?neu=1">Artikel hinzufügen</RouterLink>
    </BasePopover>
    <input
      v-model="text"
      aria-label="Pip fragen"
      :placeholder="listening ? 'Ich höre zu …' : 'Frag Pip etwas …'"
    />
    <button
      type="button"
      :disabled="listening"
      aria-label="Nachricht diktieren"
      @click="voice"
    >
      <Mic />
    </button>
    <button class="circle primary" aria-label="Nachricht senden">
      <ArrowUp />
    </button>
  </form>
</template>
