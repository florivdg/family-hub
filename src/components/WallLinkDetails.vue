<script setup>
import { notify } from "@/stores/ui";
const props = defineProps({ url: String, qr: String });
defineEmits(["close"]);
async function copy() {
  try {
    await navigator.clipboard.writeText(props.url);
    notify("Link kopiert");
  } catch {
    notify("Bitte den Link im Feld kopieren.");
  }
}
</script>
<template>
  <div class="auth-step">
    <p class="auth-muted">
      {{ qr ? "Jetzt scannen oder kopieren." : "Jetzt kopieren." }} Der Link
      wird nur einmal angezeigt.
    </p>
    <img
      v-if="qr"
      class="auth-qr"
      :src="qr"
      alt="QR-Code für die Kinderansicht"
    />
    <div class="auth-inline">
      <input
        readonly
        :value="url"
        aria-label="Privater Display-Link"
        @focus="$event.target.select()"
      />
      <button class="auth-secondary compact" @click="copy">Kopieren</button>
    </div>
    <button class="auth-secondary compact" @click="$emit('close')">
      Fertig
    </button>
  </div>
</template>
