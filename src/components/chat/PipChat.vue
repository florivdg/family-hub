<script setup>
import { useChatViewport } from "@/composables/useChatViewport";
import ChatStatus from "@/components/chat/ChatStatus.vue";
import { ref, computed, watch, nextTick } from "vue";
import { useRoute } from "vue-router";

import ChatComposer from "./ChatComposer.vue";
import ChatHeader from "./ChatHeader.vue";
import { useDay } from "@/composables/useDay";
import { usePip } from "@/composables/usePip";
import { suggestions } from "@/stores/chat";
import { family } from "@/stores/family";
import { currentParent } from "@/stores/session";
import ChatMessage from "./ChatMessage.vue";
defineProps({ compact: Boolean });
const route = useRoute();
const { day } = useDay();
const pip = usePip();
useChatViewport();
const empty = computed(() => !pip.messages.value.length && !pip.loading.value);
const prompts = computed(() =>
  empty.value && pip.enabled.value ? suggestions(route.name) : [],
);
const thread = ref();
// Keep the reading position on refresh and when prepending older messages.
watch(
  [
    thread,
    pip.thread,
    () => pip.messages.value.at(-1)?.id ?? pip.messages.value.length,
    pip.thinking,
  ],
  ([el, id, , busy], [, previousId, , wasBusy]) => {
    if (id === previousId && wasBusy && !busy) revealReply(el);
    else bottom();
  },
  { flush: "post" },
);
function bottom() {
  if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
}
function revealReply(el) {
  // A long reply should start at its first line. Leave anyone reading older messages in place.
  const reply = el?.lastElementChild;
  if (!reply?.classList.contains("message")) return;
  const distance = reply.getBoundingClientRect().top - el.getBoundingClientRect().top;
  if (distance <= el.clientHeight + 8) el.scrollTop += Math.max(0, distance - 8);
}
async function loadOlder() {
  const el = thread.value;
  const id = pip.thread.value;
  const distance = el.scrollHeight - el.scrollTop;
  await pip.loadOlder();
  await nextTick();
  if (pip.thread.value === id) el.scrollTop = el.scrollHeight - distance;
}
const greeting = computed(() => (pip.live ? currentParent.value?.name : family[0]));
function fresh() {
  if (pip.newChat()) thread.value?.scrollTo?.(0, 0);
}
function ask(q) {
  pip.send(q, day.value);
}
</script>
<template>
  <section class="conversation" aria-labelledby="pip-title">
    <ChatHeader :pip="pip" :compact="compact" @fresh="fresh" @bottom="bottom" />
    <div
      class="thread"
      ref="thread"
      role="log"
      aria-live="polite"
      :aria-busy="pip.loading.value || pip.thinking.value"
    >
      <button
        v-if="pip.more.value"
        type="button"
        class="chat-older"
        :disabled="pip.loadingOlder.value"
        @click="loadOlder"
      >
        {{ pip.loadingOlder.value ? "Lädt …" : "Ältere Nachrichten laden" }}
      </button>
      <p v-if="empty">
        Hallo{{ greeting ? " " + greeting : "" }}! Wie kann ich dir helfen?
      </p>
      <ChatStatus :pip="pip" />
      <ChatMessage
        v-for="(m, n) in pip.messages.value"
        :key="m.id ?? n"
        :message="m"
        :day="day"
        :deciding="pip.deciding.value"
        @decide="pip.decide(m.id, $event)"
      />
      <p v-if="pip.thinking.value" class="typing" role="status">
        <span class="sr-only">Pip schreibt …</span>
        <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
      </p>
    </div>
    <div v-if="prompts.length" class="suggestions" aria-label="Vorschläge">
      <button
        v-for="q in prompts"
        :key="q"
        type="button"
        :disabled="pip.thinking.value || pip.sending.value"
        @click="ask(q)"
      >
        {{ q }}
      </button>
    </div>
    <ChatComposer :session="pip" />
  </section>
</template>
