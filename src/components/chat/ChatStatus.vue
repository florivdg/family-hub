<script setup>
import { CircleAlert, RefreshCw } from "@lucide/vue";
defineProps({ pip: { type: Object, required: true } });
</script>
<template>
  <p
    v-if="pip.live && !pip.loading.value && !pip.error.value && !pip.enabled.value"
    class="chat-note"
    role="status"
  >
    Pip ist ausgeschaltet. Zum Aktivieren den Anthropic-Schlüssel auf dem Server
    hinterlegen und Kinly neu starten.
  </p>
  <p v-if="pip.loading.value" class="chat-note" role="status">
    Unterhaltung wird geladen …
  </p>
  <div v-else-if="pip.error.value" class="chat-note error" role="alert">
    <CircleAlert aria-hidden="true" />
    <span>{{ pip.error.value.message }}</span>
    <button type="button" @click="pip.retry()">
      <RefreshCw aria-hidden="true" /> Erneut laden
    </button>
  </div>
</template>
