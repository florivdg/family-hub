<script setup>
import { computed } from "vue";
import { ArrowLeft, Expand, SquarePen } from "@lucide/vue";
import ChatActions from "./ChatActions.vue";
import PipMascot from "./PipMascot.vue";
const { pip, compact } = defineProps({
  pip: { type: Object, required: true },
  compact: Boolean,
});
defineEmits(["fresh", "bottom"]);
const picked = computed({
  get: () => pip.thread.value ?? "",
  set: (id) => id && pip.open(id),
});
const current = computed(() => pip.threads.value.find((t) => t.id === picked.value));
const locked = computed(
  () => pip.sending.value || pip.changing.value || pip.deciding.value,
);
</script>
<template>
  <div class="chat-head">
    <RouterLink
      :to="compact ? '/pip' : '/'"
      :aria-label="compact ? 'Chat vergrößern' : 'Zur Startseite'"
      class="circle"
      ><Expand v-if="compact" /><ArrowLeft v-else
    /></RouterLink>
    <div class="chat-mascot" @click="$emit('bottom')"><PipMascot /></div>
    <h2 id="pip-title">Pip</h2>
    <div v-if="pip.live" class="chat-threads">
      <label class="sr-only" for="pip-thread">Unterhaltung wählen</label>
      <select
        id="pip-thread"
        v-model="picked"
        :disabled="locked || !pip.threads.value.length"
      >
        <option v-if="!current" :value="picked">Neuer Chat</option>
        <option v-for="t in pip.threads.value" :key="t.id" :value="t.id">
          {{ t.title || "Unterhaltung" }}
        </option>
      </select>
      <ChatActions v-if="current" :current="current" :locked="locked" :pip="pip" />
      <button
        type="button"
        class="circle"
        aria-label="Neuer Chat"
        title="Neuer Chat"
        :disabled="locked"
        @click="$emit('fresh')"
      >
        <SquarePen aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
