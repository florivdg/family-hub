<script setup>
const props = defineProps({
  backupCodes: {
    type: /** @type {import("vue").PropType<string[]>} */ (Array),
    required: true,
  },
});
const emit = defineEmits(["done", "error"]);
async function copyCodes() {
  try {
    await navigator.clipboard.writeText(props.backupCodes.join("\n"));
    emit("error", "");
  } catch {
    emit("error", "Kopieren ging nicht – bitte abschreiben.");
  }
}
</script>
<template>
  <div class="auth-step">
    <p class="auth-lead">
      Bewahre diese Backup-Codes sicher auf. Jeder Code funktioniert einmal, falls du
      keinen Zugriff auf die App hast. Sie werden nur jetzt angezeigt.
    </p>
    <ul class="auth-codes">
      <li v-for="c in backupCodes" :key="c">
        <code>{{ c }}</code>
      </li>
    </ul>
    <div class="auth-actions">
      <button class="auth-secondary compact" type="button" @click="copyCodes">
        Kopieren
      </button>
      <button class="auth-primary compact" type="button" @click="emit('done')">
        Gespeichert
      </button>
    </div>
  </div>
</template>
