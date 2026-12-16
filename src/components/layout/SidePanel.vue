<script setup>
import { ArrowLeft, X } from "@lucide/vue";
import ItemDetails from "@/components/items/ItemDetails.vue";
import PipChat from "@/components/chat/PipChat.vue";
defineEmits(["close"]);
</script>
<template>
  <aside
    class="drawer"
    :class="{ details: $route.params.id }"
    :aria-label="$route.params.id ? 'Details' : 'Chat mit Pip'"
  >
    <div class="heading">
      <button class="circle" aria-label="Schließen" @click="$emit('close')">
        <ArrowLeft class="mobile" /><X class="desktop" />
      </button>
    </div>
    <ItemDetails
      v-if="$route.params.id"
      :key="$route.path"
      @close="$emit('close', $event)"
    />
    <PipChat v-else compact />
  </aside>
</template>
