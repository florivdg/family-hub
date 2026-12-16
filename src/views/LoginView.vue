<script setup>
import PipMascot from "@/components/chat/PipMascot.vue";
import SignInForm from "@/components/auth/SignInForm.vue";
import { ref, nextTick, computed } from "vue";
import { ArrowLeft } from "@lucide/vue";
import { authClient, completeLogin, authMessage } from "@/auth";
import "@/assets/styles/auth.css";

const step = ref("password"); // password | totp | backup
const email = ref("");
const password = ref("");
const code = ref("");
const trustDevice = ref(false);
const busy = ref(false);
const error = ref("");
/** @type {import("vue").Ref<HTMLInputElement|null>} */
const codeInput = ref(null);
const codeModes = {
  totp: {
    title: "Bestätigungscode",
    hint: "Gib den 6-stelligen Code aus deiner Authenticator-App ein.",
    input: {
      inputmode: "numeric",
      autocomplete: "one-time-code",
      maxlength: 6,
      pattern: "[0-9]{6}",
    },
    other: "backup",
    switchLabel: "Kein Zugriff auf die App? Backup-Code nutzen",
  },
  backup: {
    title: "Backup-Code",
    hint: "Gib einen deiner gespeicherten Backup-Codes ein. Jeder Code gilt nur einmal.",
    input: { inputmode: "text", autocomplete: "off", maxlength: 32 },
    other: "totp",
    switchLabel: "Doch lieber die Authenticator-App",
  },
};
const mode = computed(() => codeModes[step.value]);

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
    if (data && "twoFactorRedirect" in data) return goTo("totp");
    completeLogin();
  });
}

function signInWithPasskey() {
  return run(async () => {
    const result = await authClient.signIn.passkey();
    if (result?.error) {
      error.value = authMessage(result.error, "Mit diesem Passkey ging es nicht.");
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
      <div class="auth-brand"><PipMascot decorative follow-cursor />Kinly</div>

      <SignInForm
        v-if="step === 'password'"
        v-model:email="email"
        v-model:password="password"
        :busy="busy"
        :error="error"
        @password-login="signIn"
        @passkey-login="signInWithPasskey"
      />
      <form v-else @submit.prevent="verify">
        <h1 id="auth-title">{{ mode.title }}</h1>
        <p class="auth-lead">{{ mode.hint }}</p>
        <label class="auth-field">
          Code
          <input
            ref="codeInput"
            v-model="code"
            v-bind="mode.input"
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
        <button class="auth-link" type="button" @click="goTo(mode.other)">
          {{ mode.switchLabel }}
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
