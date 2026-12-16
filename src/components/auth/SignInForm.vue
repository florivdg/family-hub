<script setup>
import { KeyRound } from "@lucide/vue";
import PasswordField from "./PasswordField.vue";
const email = defineModel("email", { type: String, required: true });
const password = defineModel("password", { type: String, required: true });
defineProps({ busy: Boolean, error: String });
defineEmits(["passwordLogin", "passkeyLogin"]);
</script>
<template>
  <form @submit.prevent="$emit('passwordLogin')">
    <h1 id="auth-title">Willkommen zurück</h1>
    <p class="auth-lead">Melde dich mit deinem Elternkonto an.</p>
    <label class="auth-field">
      E-Mail
      <input
        v-model="email"
        type="email"
        name="email"
        autocomplete="username webauthn"
        required
        autofocus
      />
    </label>
    <PasswordField v-model="password" name="password">Passwort</PasswordField>
    <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
    <button class="auth-primary" type="submit" :disabled="busy">
      {{ busy ? "Einen Moment …" : "Anmelden" }}
    </button>
    <div class="auth-divider"><span>oder</span></div>
    <button
      class="auth-secondary"
      type="button"
      :disabled="busy"
      @click="$emit('passkeyLogin')"
    >
      <KeyRound /> Mit Passkey anmelden
    </button>
    <p class="auth-hint">Neue Konten legt ein Elternteil für die Familie an.</p>
  </form>
</template>
