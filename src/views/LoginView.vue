<script setup>
import { ref, nextTick } from "vue";
import { KeyRound, ArrowLeft } from "@lucide/vue";
import { authClient, completeLogin, authMessage } from "@/stores/session";
import "@/assets/styles/auth.css";

const step = ref("password"); // password | totp | backup
const email = ref("");
const password = ref("");
const code = ref("");
const trustDevice = ref(false);
const busy = ref(false);
const error = ref("");
const codeInput = ref(null);

async function run(task) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await task();
  } catch {
    error.value = "Keine Verbindung. Bitte später noch einmal.";
  } finally {
    busy.value = false;
  }
}

function signIn() {
  return run(async () => {
    const { data, error: failed } = await authClient.signIn.email({
      email: email.value.trim(),
      password: password.value,
    });
    if (failed) {
      error.value = authMessage(failed, "Anmeldung fehlgeschlagen.");
      return;
    }
    password.value = "";
    if (data?.twoFactorRedirect) return goTo("totp");
    completeLogin();
  });
}

function signInWithPasskey() {
  return run(async () => {
    const result = await authClient.signIn.passkey();
    if (result?.error) {
      error.value = authMessage(
        result.error,
        "Mit diesem Passkey ging es nicht.",
      );
      return;
    }
    completeLogin();
  });
}

function verify() {
  return run(async () => {
    const value = code.value.replace(/\s+/g, "");
    const { error: failed } =
      step.value === "totp"
        ? await authClient.twoFactor.verifyTotp({
            code: value,
            trustDevice: trustDevice.value,
          })
        : await authClient.twoFactor.verifyBackupCode({
            code: value,
            trustDevice: trustDevice.value,
          });
    if (failed) {
      error.value = authMessage(failed, "Der Code stimmt nicht.");
      code.value = "";
      return;
    }
    completeLogin();
  });
}

async function goTo(next) {
  step.value = next;
  code.value = "";
  error.value = "";
  await nextTick();
  codeInput.value?.focus();
}
</script>

<template>
  <main class="auth-screen">
    <section class="auth-card" aria-labelledby="auth-title">
      <p class="auth-brand">Kinly</p>

      <form v-if="step === 'password'" @submit.prevent="signIn">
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
        <label class="auth-field">
          Passwort
          <input
            v-model="password"
            type="password"
            name="password"
            autocomplete="current-password"
            required
          />
        </label>
        <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
        <button class="auth-primary" type="submit" :disabled="busy">
          {{ busy ? "Einen Moment …" : "Anmelden" }}
        </button>
        <div class="auth-divider"><span>oder</span></div>
        <button
          class="auth-secondary"
          type="button"
          :disabled="busy"
          @click="signInWithPasskey"
        >
          <KeyRound /> Mit Passkey anmelden
        </button>
        <p class="auth-hint">
          Neue Konten legt ein Elternteil für die Familie an.
        </p>
      </form>

      <form v-else @submit.prevent="verify">
        <h1 id="auth-title">
          {{ step === "totp" ? "Bestätigungscode" : "Backup-Code" }}
        </h1>
        <p class="auth-lead">
          {{
            step === "totp"
              ? "Gib den 6-stelligen Code aus deiner Authenticator-App ein."
              : "Gib einen deiner gespeicherten Backup-Codes ein. Jeder Code gilt nur einmal."
          }}
        </p>
        <label class="auth-field">
          Code
          <input
            ref="codeInput"
            v-model="code"
            :inputmode="step === 'totp' ? 'numeric' : 'text'"
            :autocomplete="step === 'totp' ? 'one-time-code' : 'off'"
            :maxlength="step === 'totp' ? 6 : 32"
            :pattern="step === 'totp' ? '[0-9]{6}' : null"
            spellcheck="false"
            required
          />
        </label>
        <label class="auth-check">
          <input v-model="trustDevice" type="checkbox" />
          Diesem Gerät 30 Tage vertrauen
        </label>
        <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
        <button class="auth-primary" type="submit" :disabled="busy">
          {{ busy ? "Prüfe …" : "Bestätigen" }}
        </button>
        <button
          class="auth-link"
          type="button"
          @click="goTo(step === 'totp' ? 'backup' : 'totp')"
        >
          {{
            step === "totp"
              ? "Kein Zugriff auf die App? Backup-Code nutzen"
              : "Doch lieber die Authenticator-App"
          }}
        </button>
        <button
          class="auth-link"
          type="button"
          @click="((step = 'password'), (error = ''))"
        >
          <ArrowLeft /> Zurück zur Anmeldung
        </button>
      </form>
    </section>
  </main>
</template>
