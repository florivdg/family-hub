<script setup>
import AuthFormActions from "./AuthFormActions.vue";
import BackupCodes from "@/components/auth/BackupCodes.vue";
import AuthenticatorScan from "@/components/auth/AuthenticatorScan.vue";
import PasswordField from "./PasswordField.vue";
import { computed, ref } from "vue";
import { ShieldCheck } from "@lucide/vue";
import QRCode from "qrcode";
import { authClient, authMessage } from "@/auth";
import { currentParent as parent } from "@/stores/session";
/* Authenticator (TOTP) */
const stage = ref("idle"); // idle | password | scan | codes | disable | regenerate
const password = ref("");
const code = ref("");
const qr = ref("");
const secret = ref("");
/** @type {import("vue").Ref<string[]>} */
const backupCodes = ref([]);
const totpBusy = ref(false);
const totpError = ref("");

function open(next) {
  stage.value = next;
  password.value = "";
  code.value = "";
  totpError.value = "";
}

function reset() {
  open("idle");
  qr.value = "";
  secret.value = "";
  backupCodes.value = [];
}

async function guarded(task) {
  if (totpBusy.value) return;
  totpBusy.value = true;
  totpError.value = "";
  try {
    await task();
  } catch {
    totpError.value = "Keine Verbindung. Bitte später noch einmal.";
  } finally {
    totpBusy.value = false;
  }
}

const startSetup = () =>
  guarded(async () => {
    const { data, error } = await authClient.twoFactor.enable({
      password: password.value,
      issuer: "Kinly",
    });
    password.value = "";
    if (error) return (totpError.value = authMessage(error));
    if (!("totpURI" in data)) return (totpError.value = "Kein QR-Code verfügbar.");
    secret.value = new URL(data.totpURI).searchParams.get("secret") ?? "";
    qr.value = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 220 });
    backupCodes.value = data.backupCodes;
    stage.value = "scan";
  });

const confirmSetup = () =>
  guarded(async () => {
    const { error } = await authClient.twoFactor.verifyTotp({
      code: code.value.replace(/\s+/g, ""),
    });
    if (error) {
      code.value = "";
      return (totpError.value = authMessage(error, "Der Code stimmt nicht."));
    }
    if (parent.value) parent.value.twoFactorEnabled = true;
    qr.value = "";
    secret.value = "";
    stage.value = "codes";
  });

const regenerate = () =>
  guarded(async () => {
    const { data, error } = await authClient.twoFactor.generateBackupCodes({
      password: password.value,
    });
    password.value = "";
    if (error) return (totpError.value = authMessage(error));
    backupCodes.value = data.backupCodes;
    stage.value = "codes";
  });

const disable = () =>
  guarded(async () => {
    const { error } = await authClient.twoFactor.disable({
      password: password.value,
    });
    password.value = "";
    if (error) return (totpError.value = authMessage(error));
    if (parent.value) parent.value.twoFactorEnabled = false;
    reset();
  });

const status = computed(() =>
  parent.value?.twoFactorEnabled
    ? "Aktiv – bei der Anmeldung mit Passwort wird ein Code abgefragt."
    : "Nicht eingerichtet.",
);
const actions = {
  password: {
    style: "auth-primary",
    title: "Einrichten",
    label: "Weiter",
    run: startSetup,
  },
  regenerate: {
    style: "auth-secondary",
    title: "Neue Backup-Codes",
    label: "Codes erzeugen",
    run: regenerate,
  },
  disable: {
    style: "auth-danger",
    title: "Deaktivieren",
    label: "Deaktivieren",
    run: disable,
  },
};
const options = computed(() =>
  parent.value?.twoFactorEnabled ? ["regenerate", "disable"] : ["password"],
);
const action = computed(() => actions[stage.value]);
</script>
<template>
  <article class="auth-panel">
    <h2>Authenticator-App</h2>
    <p class="auth-status" :class="{ on: parent?.twoFactorEnabled }">
      <ShieldCheck />
      {{ status }}
    </p>

    <div v-if="stage === 'idle'" class="auth-actions">
      <button
        v-for="name in options"
        :key="name"
        class="compact"
        :class="actions[name].style"
        type="button"
        @click="open(name)"
      >
        {{ actions[name].title }}
      </button>
    </div>

    <form v-else-if="action" class="auth-step" @submit.prevent="action.run()">
      <PasswordField v-model="password" autofocus
        >Zur Bestätigung dein Passwort</PasswordField
      >
      <p v-if="stage === 'regenerate'" class="auth-hint">
        Die bisherigen Backup-Codes werden dabei ungültig.
      </p>
      <AuthFormActions :busy="totpBusy" :danger="stage === 'disable'" @cancel="reset">{{
        action.label
      }}</AuthFormActions>
    </form>

    <AuthenticatorScan
      v-else-if="stage === 'scan'"
      :qr="qr"
      :secret="secret"
      :totp-busy="totpBusy"
      v-model="code"
      @confirm="confirmSetup"
      @cancel="reset"
    />
    <BackupCodes
      v-else-if="stage === 'codes'"
      :backup-codes="backupCodes"
      @done="reset"
      @error="totpError = $event"
    />
    <p v-if="totpError" class="auth-error" role="alert">{{ totpError }}</p>
  </article>
</template>
