<script setup>
import { ref, onMounted } from "vue";
import { KeyRound, Trash2, Plus } from "@lucide/vue";
import { authClient, authMessage } from "@/auth";
/* Passkeys */
/** @type {import("vue").Ref<Array<{id:string,name?:string|null,createdAt:Date|string}>>} */
const passkeys = ref([]);
const passkeysLoading = ref(true);
const passkeyName = ref("");
const displayName = (name) => name || "Passkey";
const passkeyBusy = ref(false);
const passkeyError = ref("");

async function loadPasskeys() {
  passkeysLoading.value = true;
  try {
    const { data, error } = await authClient.passkey.listUserPasskeys();
    if (error) passkeyError.value = authMessage(error, "Passkeys nicht geladen.");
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
      name: displayName(passkeyName.value.trim()),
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
  if (!confirm(`Passkey „${displayName(key.name)}“ entfernen?`)) return;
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

onMounted(loadPasskeys);
</script>
<template>
  <article class="auth-panel">
    <h2>Passkeys</h2>
    <p class="auth-lead">
      Melde dich mit Fingerabdruck, Gesicht oder Geräte-PIN an – ohne Passwort.
    </p>
    <ul class="auth-list" aria-live="polite">
      <li v-if="passkeysLoading" class="auth-muted">Lade …</li>
      <li v-else-if="!passkeys.length" class="auth-muted">Noch kein Passkey angelegt.</li>
      <li v-for="key in passkeys" :key="key.id">
        <KeyRound />
        <div>
          <strong>{{ displayName(key.name) }}</strong>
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
</template>
