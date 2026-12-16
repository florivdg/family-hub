<script setup>
import { ref } from "vue";
import { useQuery, useMutation } from "@pinia/colada";
import { Monitor } from "@lucide/vue";
import QRCode from "qrcode";
import { notify } from "@/stores/ui";

const local = location.hostname === "localhost";
const label = ref("Küche");
const issued = ref(null);
const qr = ref("");
async function request(path = "", method = "GET", body) {
  const res = await fetch("/api/walls" + path, {
    method,
    headers: { "X-Kinly": "wall", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error();
  if (res.status !== 204) return res.json();
}
const links = useQuery({ key: ["walls"], query: () => request() });
const { mutate, isLoading } = useMutation({
  mutation: (id) =>
    id
      ? request("/" + id, "DELETE")
      : request("", "POST", { label: label.value }),
  async onSuccess(result, id) {
    links.refetch();
    if (id) {
      if (issued.value?.id === id) issued.value = null;
      notify("Link gesperrt");
      return;
    }
    const url = location.origin + "/kinder#token=" + result.token;
    issued.value = { url, id: result.id };
    qr.value = "";
    if (local) return;
    qr.value = await QRCode.toDataURL(url, { width: 192, margin: 2 }).catch(
      () => "",
    );
  },
  onError: () => notify("Wanddisplay konnte nicht aktualisiert werden."),
});
function revoke(link) {
  if (confirm("Link für „" + link.label + "“ sperren?")) mutate(link.id);
}
async function copy() {
  try {
    await navigator.clipboard.writeText(issued.value.url);
    notify("Link kopiert");
  } catch {
    notify("Bitte den Link im Feld kopieren.");
  }
}
</script>
<template>
  <article class="auth-panel">
    <h2>Wanddisplay</h2>
    <div class="auth-step">
      <p class="auth-muted">
        Wer den Link hat, kann ohne Anmeldung die Kinderansicht lesen. Sie zeigt
        die aktuelle Woche und je vier Wochen davor und danach.
      </p>
      <p v-if="local" class="auth-muted">
        Dieser Testlink funktioniert nur auf diesem Rechner. Für das iPad den
        Link auf dem HTTPS-Server erstellen.
      </p>
      <form class="auth-inline" @submit.prevent="mutate(null)">
        <input
          v-model.trim="label"
          aria-label="Name des Displays"
          maxlength="60"
          required
          placeholder="z. B. Küche"
        />
        <button class="auth-primary compact" :disabled="isLoading || !label">
          Link erstellen
        </button>
      </form>
      <div v-if="issued" class="auth-step">
        <p class="auth-muted">
          {{ qr ? "Jetzt scannen oder kopieren." : "Jetzt kopieren." }} Der Link
          wird nur einmal angezeigt.
        </p>
        <img
          v-if="qr"
          class="auth-qr"
          :src="qr"
          alt="QR-Code für die Kinderansicht"
        />
        <div class="auth-inline">
          <input
            readonly
            :value="issued.url"
            aria-label="Privater Display-Link"
            @focus="$event.target.select()"
          />
          <button class="auth-secondary compact" @click="copy">Kopieren</button>
        </div>
        <button class="auth-secondary compact" @click="issued = null">
          Fertig
        </button>
      </div>
      <button v-if="links.error.value" @click="links.refetch()">
        Links erneut laden
      </button>
      <ul class="auth-list" v-if="links.data.value?.length">
        <li v-for="link in links.data.value" :key="link.id">
          <Monitor />
          <div>
            <strong>{{ link.label }}</strong><small>{{
              new Date(link.created).toLocaleString("de-DE")
            }}</small>
          </div>
          <button
            class="auth-danger compact"
            :disabled="isLoading"
            @click="revoke(link)"
          >
            Sperren
          </button>
        </li>
      </ul>
    </div>
  </article>
</template>
