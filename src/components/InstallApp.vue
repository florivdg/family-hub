<script setup>
import { ref } from "vue";
import { Download, Share } from "@lucide/vue";
import { installPrompt, installed } from "@/pwa";
const help = ref(false);
const apple =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
async function install() {
  const prompt = installPrompt.value;
  if (!prompt) {
    help.value = !help.value;
    return;
  }
  installPrompt.value = null;
  try {
    await prompt.prompt();
  } catch {
    help.value = true;
  }
}
</script>
<template>
  <div v-if="!installed" class="install-app">
    <button
      class="row"
      type="button"
      @click="install"
      :aria-expanded="installPrompt ? undefined : help"
    >
      <img src="/icons/kinly-192.png" width="32" height="32" alt="" />Kinly
      installieren<Download />
    </button>
    <p v-if="help && apple">
      Öffne Kinly in Safari. Tippe auf „Teilen“ <Share aria-hidden="true" /> und
      dann auf „Zum Home-Bildschirm“. Wähle „Als Web-App öffnen“ und
      „Hinzufügen“.
    </p>
    <p v-else-if="help">
      Öffne das Menü deines Browsers und wähle „App installieren“ oder „Zum
      Startbildschirm hinzufügen“. Falls die Option fehlt, öffne Kinly in einem
      regulären Browserfenster.
    </p>
  </div>
</template>
<style scoped>
.install-app {
  border-top: 1px solid var(--line);
}
img {
  border-radius: 8px;
}
p {
  color: var(--muted);
  font-size: 15px;
  line-height: 1.5;
  padding: 0 0 12px;
}
p svg {
  vertical-align: middle;
}
</style>
