<script setup>
import { X } from "@lucide/vue";
import { notice } from "@/stores/ui";
</script>
<template>
  <div v-if="notice" role="status" class="toast">
    {{ notice.message }}
    <button
      v-if="notice.undo"
      @click="
        notice.undo();
        notice = null;
      "
    >
      Rückgängig
    </button>
    <button aria-label="Hinweis schließen" @click="notice = null"><X /></button>
  </div>
</template>
