<script setup>
import AuthFormActions from "./AuthFormActions.vue";
import PasswordField from "./PasswordField.vue";
import { ref } from "vue";
import PasskeySettings from "./PasskeySettings.vue";
import AuthenticatorSettings from "./AuthenticatorSettings.vue";
import { LogOut } from "@lucide/vue";
import { authClient, logout, authMessage } from "@/auth";
import { currentParent } from "@/stores/session";
import "@/assets/styles/auth.css";

const parent = currentParent;
const changing = ref(false);
const oldPassword = ref("");
const newPassword = ref("");
const passwordBusy = ref(false);
const passwordMessage = ref("");
function closeChange() {
  oldPassword.value = newPassword.value = passwordMessage.value = "";
  changing.value = false;
}
async function changePassword() {
  passwordBusy.value = true;
  passwordMessage.value = "";
  try {
    const { error } = await authClient.changePassword({
      currentPassword: oldPassword.value,
      newPassword: newPassword.value,
      revokeOtherSessions: true,
    });
    if (error) {
      passwordMessage.value = authMessage(
        error,
        "Passwort konnte nicht geändert werden.",
      );
      return;
    }
    closeChange();
    passwordMessage.value =
      "Passwort geändert. Andere Geräte wurden abgemeldet.";
  } catch {
    passwordMessage.value = "Keine Verbindung. Bitte erneut versuchen.";
  } finally {
    passwordBusy.value = false;
  }
}

const signingOut = ref(false);
async function signOut() {
  signingOut.value = true;
  await logout().finally(() => (signingOut.value = false));
}
</script>

<template>
  <article class="auth-panel">
    <h2>Konto</h2>
    <div class="auth-account">
      <span class="auth-avatar" aria-hidden="true">{{
        parent.name?.[0] ?? "?"
      }}</span>
      <div>
        <strong>{{ parent.name }}</strong>
        <small>{{ parent.email }}</small>
      </div>
      <button
        class="auth-secondary compact"
        type="button"
        :disabled="signingOut"
        @click="signOut"
      >
        <LogOut /> {{ signingOut ? "Abmelden …" : "Abmelden" }}
      </button>
    </div>
    <button
      v-if="!changing"
      class="auth-link"
      @click="
        changing = true;
        passwordMessage = '';
      "
    >
      Passwort ändern
    </button>
    <form v-else class="auth-step" @submit.prevent="changePassword">
      <PasswordField v-model="oldPassword">Aktuelles Passwort</PasswordField>
      <PasswordField
        v-model="newPassword"
        minlength="12"
        maxlength="128"
        autocomplete="new-password"
        >Neues Passwort (mindestens 12 Zeichen)</PasswordField
      >
      <AuthFormActions :busy="passwordBusy" @cancel="closeChange"
        >Speichern und andere Geräte abmelden</AuthFormActions
      >
    </form>
    <p v-if="passwordMessage" role="status" class="auth-muted">
      {{ passwordMessage }}
    </p>
  </article>

  <PasskeySettings /><AuthenticatorSettings />
</template>
