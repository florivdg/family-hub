<script setup>
import { ref, computed } from "vue";
import { Plus, Mic, ArrowUp, LoaderCircle } from "@lucide/vue";
import { text } from "@/stores/chat";
import { notify } from "@/stores/ui";
import BasePopover from "@/components/ui/BasePopover.vue";
import { openChat } from "@/router/navigation";
import { useRoute, useRouter } from "vue-router";
import { useDay } from "@/composables/useDay";
import { usePip } from "@/composables/usePip";
const route = useRoute(),
  router = useRouter();
const { day } = useDay();
const props = defineProps({ session: Object });
const pip = props.session ?? usePip();
const listening = ref(false);
const locked = computed(
  () => !pip.enabled.value || pip.sending.value || pip.thinking.value,
);
const placeholder = computed(() =>
  listening.value
    ? "Ich höre zu …"
    : !pip.enabled.value
      ? "Pip ist aus"
      : pip.thinking.value
        ? "Pip antwortet gleich …"
        : "Frag Pip etwas …",
);
function voice() {
  const Speech =
    Reflect.get(window, "SpeechRecognition") ||
    Reflect.get(window, "webkitSpeechRecognition");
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
const fromHome = computed(() => route.name === "Start" && !route.query.pip);
function submit() {
  if (text.value.trim() && !locked.value) pip.send(text.value, day.value);
  if (fromHome.value) openChat(router);
}
</script>
<template>
  <form class="composer" :aria-busy="pip.sending.value" @submit.prevent="submit">
    <BasePopover trigger="circle" label="Schnell hinzufügen">
      <template #icon><Plus /></template>
      <RouterLink :to="{ path: '/kalender/termin/neu', query: { datum: day } }"
        >Termin erstellen</RouterLink
      >
      <RouterLink to="/aufgaben/neu">Aufgabe erstellen</RouterLink>
    </BasePopover>
    <input
      v-model="text"
      aria-label="Pip fragen"
      maxlength="2000"
      enterkeyhint="send"
      :readonly="!pip.enabled.value"
      :placeholder="placeholder"
    />
    <button
      type="button"
      v-if="pip.enabled.value"
      :disabled="listening"
      aria-label="Nachricht diktieren"
      @click="voice"
    >
      <Mic />
    </button>
    <button
      class="circle primary"
      :disabled="locked"
      :aria-label="locked && pip.enabled.value ? 'Pip antwortet' : 'Nachricht senden'"
    >
      <LoaderCircle v-if="pip.sending.value" class="spin" /><ArrowUp v-else />
    </button>
  </form>
</template>
