<script setup>
import { ref, onMounted } from "vue";
import QRCode from "qrcode";
import { KeyRound, Trash2, Plus, ShieldCheck, LogOut } from "@lucide/vue";
import {
  authClient,
  currentParent,
  logout,
  authMessage,
} from "@/stores/session";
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

/* Passkeys */
const passkeys = ref([]);
const passkeysLoading = ref(true);
const passkeyName = ref("");
const passkeyBusy = ref(false);
const passkeyError = ref("");

async function loadPasskeys() {
  passkeysLoading.value = true;
  try {
    const { data, error } = await authClient.passkey.listUserPasskeys();
    if (error)
      passkeyError.value = authMessage(error, "Passkeys nicht geladen.");
    else passkeys.value = data ?? [];
  } catch {
    passkeyError.value = "Passkeys nicht geladen.";
  } finally {
    passkeysLoading.value = false;
  }
}

async function addPasskey() {
  passkeyBusy.value = true;
  passkeyError.value = "";
  try {
    const result = await authClient.passkey.addPasskey({
      name: passkeyName.value.trim() || "Passkey",
    });
    if (result?.error)
      passkeyError.value = authMessage(result.error, "Passkey nicht angelegt.");
    else {
      passkeyName.value = "";
      await loadPasskeys();
    }
  } catch {
    passkeyError.value = "Passkey nicht angelegt.";
  } finally {
    passkeyBusy.value = false;
  }
}

async function removePasskey(key) {
  if (!confirm(`Passkey „${key.name || "Passkey"}“ entfernen?`)) return;
  passkeyError.value = "";
  try {
    const { error } = await authClient.passkey.deletePasskey({ id: key.id });
    if (error) passkeyError.value = authMessage(error, "Nicht entfernt.");
    else passkeys.value = passkeys.value.filter((p) => p.id !== key.id);
  } catch {
    passkeyError.value = "Nicht entfernt.";
  }
}

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("de-DE", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

/* Authenticator (TOTP) */
const stage = ref("idle"); // idle | password | scan | codes | disable | regenerate
const password = ref("");
const code = ref("");
const qr = ref("");
const secret = ref("");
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
    secret.value = new URL(data.totpURI).searchParams.get("secret") ?? "";
    qr.value = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 220 });
    backupCodes.value = data.backupCodes ?? [];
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
    parent.value = { ...parent.value, twoFactorEnabled: true };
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
    backupCodes.value = data.backupCodes ?? [];
    stage.value = "codes";
  });

const disable = () =>
  guarded(async () => {
    const { error } = await authClient.twoFactor.disable({
      password: password.value,
    });
    password.value = "";
    if (error) return (totpError.value = authMessage(error));
    parent.value = { ...parent.value, twoFactorEnabled: false };
    reset();
  });

async function copyCodes() {
  try {
    await navigator.clipboard.writeText(backupCodes.value.join("\n"));
    totpError.value = "";
  } catch {
    totpError.value = "Kopieren ging nicht – bitte abschreiben.";
  }
}

const signingOut = ref(false);
async function signOut() {
  signingOut.value = true;
  await logout().finally(() => (signingOut.value = false));
}

onMounted(loadPasskeys);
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
      <label class="auth-field"
        >Aktuelles Passwort<input
          type="password"
          v-model="oldPassword"
          autocomplete="current-password"
          required
      /></label>
      <label class="auth-field"
        >Neues Passwort (mindestens 12 Zeichen)<input
          type="password"
          v-model="newPassword"
          minlength="12"
          maxlength="128"
          autocomplete="new-password"
          required
      /></label>
      <div class="auth-actions">
        <button class="auth-primary compact" :disabled="passwordBusy">
          Speichern und andere Geräte abmelden
        </button>
        <button class="auth-link" type="button" @click="closeChange">
          Abbrechen
        </button>
      </div>
    </form>
    <p v-if="passwordMessage" role="status" class="auth-muted">
      {{ passwordMessage }}
    </p>
  </article>

  <article class="auth-panel">
    <h2>Passkeys</h2>
    <p class="auth-lead">
      Melde dich mit Fingerabdruck, Gesicht oder Geräte-PIN an – ohne Passwort.
    </p>
    <ul class="auth-list" aria-live="polite">
      <li v-if="passkeysLoading" class="auth-muted">Lade …</li>
      <li v-else-if="!passkeys.length" class="auth-muted">
        Noch kein Passkey angelegt.
      </li>
      <li v-for="key in passkeys" :key="key.id">
        <KeyRound />
        <div>
          <strong>{{ key.name || "Passkey" }}</strong>
          <small>Angelegt am {{ formatDate(key.createdAt) }}</small>
        </div>
        <button
          class="auth-icon"
          type="button"
          :aria-label="`${key.name || 'Passkey'} entfernen`"
          @click="removePasskey(key)"
        >
          <Trash2 />
        </button>
      </li>
    </ul>
    <form class="auth-inline" @submit.prevent="addPasskey">
      <input
        v-model="passkeyName"
        placeholder="Name, z. B. iPhone"
        maxlength="60"
        aria-label="Name des Passkeys"
      />
      <button class="auth-primary compact" :disabled="passkeyBusy">
        <Plus /> {{ passkeyBusy ? "Warte …" : "Hinzufügen" }}
      </button>
    </form>
    <p v-if="passkeyError" class="auth-error" role="alert">
      {{ passkeyError }}
    </p>
  </article>

  <article class="auth-panel">
    <h2>Authenticator-App</h2>
    <p class="auth-status" :class="{ on: parent.twoFactorEnabled }">
      <ShieldCheck />
      {{
        parent.twoFactorEnabled
          ? "Aktiv – bei der Anmeldung mit Passwort wird ein Code abgefragt."
          : "Nicht eingerichtet."
      }}
    </p>

    <div v-if="stage === 'idle'" class="auth-actions">
      <button
        v-if="!parent.twoFactorEnabled"
        class="auth-primary compact"
        type="button"
        @click="open('password')"
      >
        Einrichten
      </button>
      <template v-else>
        <button
          class="auth-secondary compact"
          type="button"
          @click="open('regenerate')"
        >
          Neue Backup-Codes
        </button>
        <button
          class="auth-danger compact"
          type="button"
          @click="open('disable')"
        >
          Deaktivieren
        </button>
      </template>
    </div>

    <form
      v-else-if="['password', 'regenerate', 'disable'].includes(stage)"
      class="auth-step"
      @submit.prevent="
        stage === 'password'
          ? startSetup()
          : stage === 'regenerate'
            ? regenerate()
            : disable()
      "
    >
      <label class="auth-field">
        Zur Bestätigung dein Passwort
        <input
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
          autofocus
        />
      </label>
      <p v-if="stage === 'regenerate'" class="auth-hint">
        Die bisherigen Backup-Codes werden dabei ungültig.
      </p>
      <div class="auth-actions">
        <button
          :class="stage === 'disable' ? 'auth-danger' : 'auth-primary'"
          class="compact"
          :disabled="totpBusy"
        >
          {{
            stage === "password"
              ? "Weiter"
              : stage === "regenerate"
                ? "Codes erzeugen"
                : "Deaktivieren"
          }}
        </button>
        <button class="auth-link" type="button" @click="reset">
          Abbrechen
        </button>
      </div>
    </form>

    <form
      v-else-if="stage === 'scan'"
      class="auth-step"
      @submit.prevent="confirmSetup"
    >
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
      <div class="auth-actions">
        <button class="auth-primary compact" :disabled="totpBusy">
          Bestätigen
        </button>
        <button class="auth-link" type="button" @click="reset">
          Abbrechen
        </button>
      </div>
    </form>

    <div v-else-if="stage === 'codes'" class="auth-step">
      <p class="auth-lead">
        Bewahre diese Backup-Codes sicher auf. Jeder Code funktioniert einmal,
        falls du keinen Zugriff auf die App hast. Sie werden nur jetzt
        angezeigt.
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
        <button class="auth-primary compact" type="button" @click="reset">
          Gespeichert
        </button>
      </div>
    </div>

    <p v-if="totpError" class="auth-error" role="alert">{{ totpError }}</p>
  </article>
</template>
