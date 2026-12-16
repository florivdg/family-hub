<script setup>
import { computed } from "vue";
import { ArrowLeft, Expand, SquarePen } from "@lucide/vue";
import PipMascot from "./PipMascot.vue";
const { pip, compact } = defineProps({ pip: Object, compact: Boolean });
defineEmits(["fresh", "bottom"]);
const picked = computed({
  get: () => pip.thread.value ?? "",
  set: (id) => id && pip.open(id),
});
// The open thread may be a fresh, unsaved chat that is not in the list yet.
const choices = computed(() => {
  const list = pip.threads.value;
  return pip.thread.value && !list.some((t) => t.id === pip.thread.value)
    ? [{ id: pip.thread.value, title: "Neuer Chat" }, ...list]
    : list;
});
</script>
<template>
  <div class="chat-head">
    <RouterLink
      :to="compact ? '/pip' : '/'"
      :aria-label="compact ? 'Chat vergrößern' : 'Zur Startseite'"
      class="circle"
      ><Expand v-if="compact" /><ArrowLeft v-else
    /></RouterLink>
    <PipMascot @click="$emit('bottom')" />
    <h2 id="pip-title">Pip</h2>
    <div v-if="pip.live" class="chat-threads">
      <label class="sr-only" for="pip-thread">Unterhaltung wählen</label>
      <select
        id="pip-thread"
        v-model="picked"
        :disabled="pip.sending.value || !choices.length"
      >
        <option v-for="t in choices" :key="t.id" :value="t.id">
          {{ t.title || "Unterhaltung" }}
        </option>
      </select>
      <button
        type="button"
        class="circle"
        aria-label="Neuer Chat"
        title="Neuer Chat"
        :disabled="pip.sending.value"
        @click="$emit('fresh')"
      >
        <SquarePen aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
