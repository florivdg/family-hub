<script setup lang="ts">
import { ref } from "vue";
import { Copy, X } from "@lucide/vue";
const props = defineProps<{ drafts: string[] }>();
const emit = defineEmits(["dismiss"]);
const copied = ref(false);
const text = ref<HTMLTextAreaElement>();
async function copy() {
  try {
    await navigator.clipboard.writeText(props.drafts.join("\n\n"));
    copied.value = true;
  } catch {
    text.value?.focus();
    text.value?.select();
  }
}
</script>
<template>
  <details class="unsaved" open>
    <summary role="alert">Speichern nicht bestätigt</summary>
    <p>Bitte den aktuellen Stand prüfen. Deine Eingaben bleiben bis zum Neuladen hier.</p>
    <textarea
      readonly
      ref="text"
      aria-label="Ungesicherte Änderungen"
      :value="drafts.join('\n\n')"
    />
    <div>
      <button @click="copy"><Copy />{{ copied ? "Kopiert" : "Kopieren" }}</button>
      <button @click="emit('dismiss')"><X /> Verwerfen</button>
    </div>
  </details>
</template>
<style scoped>
.unsaved {
  position: fixed;
  z-index: 200;
  left: 50%;
  transform: translateX(-50%);
  top: max(10px, env(safe-area-inset-top));
  width: min(390px, 94vw);
  max-height: 80dvh;
  overflow: auto;
  border-radius: 20px;
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  box-shadow: 0 10px 45px #23143e38;
  font-size: 14px;
  line-height: 1.4;
}
summary {
  font-weight: 750;
  cursor: pointer;
}
p {
  margin: 8px 0;
}
textarea {
  width: 100%;
  padding: 10px;
  font-size: 16px;
  background: var(--soft);
  border-radius: 8px;
}
.unsaved div {
  display: flex;
  justify-content: space-between;
}
button {
  color: var(--accent);
  font-weight: 700;
  gap: 6px;
  min-height: 44px;
}
</style>
