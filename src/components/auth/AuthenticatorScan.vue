<script setup>
import AuthFormActions from "./AuthFormActions.vue";
const code = defineModel({ type: String, required: true });
defineProps({ qr: String, secret: String, totpBusy: Boolean });
defineEmits(["confirm", "cancel"]);
</script>
<template>
  <form class="auth-step" @submit.prevent="$emit('confirm')">
    <ol class="auth-steps">
      <li>Scanne den QR-Code mit deiner Authenticator-App.</li>
      <li>Gib den angezeigten 6-stelligen Code ein.</li>
    </ol>
    <img
      class="auth-qr"
      :src="qr"
      width="220"
      height="220"
      alt="QR-Code für die Authenticator-App"
    />
    <details v-if="secret" class="auth-secret">
      <summary>Code nicht scannbar? Schlüssel anzeigen</summary>
      <code>{{ secret }}</code>
    </details>
    <label class="auth-field">
      Code aus der App
      <input
        v-model="code"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="6"
        pattern="[0-9]{6}"
        required
      />
    </label>
    <AuthFormActions :busy="totpBusy" @cancel="$emit('cancel')"
      >Bestätigen</AuthFormActions
    >
  </form>
</template>
