<script setup>
import { ref, computed, watch, nextTick } from "vue";
import { useRoute } from "vue-router";
import {
  ArrowRight,
  ArrowLeft,
  Expand,
  CalendarCheck,
  CircleAlert,
  Download,
  RefreshCw,
  SquarePen,
} from "@lucide/vue";
import ChatComposer from "./ChatComposer.vue";
import PipMascot from "./PipMascot.vue";
import { useDay } from "@/composables/useDay";
import { usePip } from "@/composables/usePip";
import { fileKind, fileSize, suggestions } from "@/stores/chat";
import { family } from "@/stores/family";
import { currentParent } from "@/stores/session";
import { items } from "@/stores/items";
import { detail } from "@/router/navigation";
import { clock } from "@/utils/dates";
defineProps({ compact: Boolean });
const route = useRoute();
const { day } = useDay();
const pip = usePip();
const prompts = computed(() => suggestions(route.name));
const states = {
  pending: "Wartet auf eure Bestätigung",
  applying: "Wird übernommen …",
  confirmed: "Übernommen",
  cancelled: "Verworfen",
  failed: "Status unklar. Bitte vor einem neuen Versuch prüfen.",
};
const thread = ref();
// Keep the reading position on refresh and when prepending older messages.
watch(
  [
    thread,
    pip.thread,
    () => pip.messages.value.at(-1)?.id ?? pip.messages.value.length,
    pip.thinking,
  ],
  () => {
    if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
  },
  { flush: "post" },
);
async function loadOlder() {
  const el = thread.value;
  const id = pip.thread.value;
  const distance = el.scrollHeight - el.scrollTop;
  await pip.loadOlder();
  await nextTick();
  if (pip.thread.value === id) el.scrollTop = el.scrollHeight - distance;
}
const greeting = computed(() =>
  pip.live ? currentParent.value?.name : family[0],
);
const picked = computed({
  get: () => pip.thread.value ?? "",
  set: (id) => id && pip.open(id),
});
// The open thread may be a fresh, unsaved chat that is not in the list yet.
const choices = computed(() => {
  const list = pip.threads.value;
  return pip.thread.value && !list.some((t) => t.id === pip.thread.value)
    ? [{ id: pip.thread.value, title: "Neuer Chat" }, ...list]
    : list;
});
function fresh() {
  if (pip.newChat()) thread.value?.scrollTo?.(0, 0);
}
function ask(q) {
  pip.send(q, day.value);
}
</script>
<template>
  <section class="conversation" aria-labelledby="pip-title">
    <div class="chat-head">
      <RouterLink
        :to="compact ? '/pip' : '/'"
        :aria-label="compact ? 'Chat vergrößern' : 'Zur Startseite'"
        class="circle"
        ><Expand v-if="compact" /><ArrowLeft v-else
      /></RouterLink>
      <PipMascot @click="thread.scrollTop = thread.scrollHeight" />
      <h2 id="pip-title">Pip</h2>
      <div v-if="pip.live" class="chat-threads">
        <label class="sr-only" for="pip-thread">Unterhaltung wählen</label>
        <select
          id="pip-thread"
          v-model="picked"
          :disabled="pip.sending.value || !choices.length"
        >
          <option v-for="t in choices" :key="t.id" :value="t.id">
            {{ t.title || "Unterhaltung" }}
          </option>
        </select>
        <button
          type="button"
          class="circle"
          aria-label="Neuer Chat"
          title="Neuer Chat"
          :disabled="pip.sending.value"
          @click="fresh"
        >
          <SquarePen aria-hidden="true" />
        </button>
      </div>
    </div>
    <div
      class="thread"
      ref="thread"
      role="log"
      aria-live="polite"
      :aria-busy="pip.loading.value || pip.thinking.value"
    >
      <button
        v-if="pip.more.value"
        type="button"
        class="chat-older"
        :disabled="pip.loadingOlder.value"
        @click="loadOlder"
      >
        {{ pip.loadingOlder.value ? "Lädt …" : "Ältere Nachrichten laden" }}
      </button>
      <p>Hallo{{ greeting ? " " + greeting : "" }}! Wie kann ich dir helfen?</p>
      <p v-if="pip.live && !pip.enabled.value" class="chat-note" role="status">
        Pip ist ausgeschaltet. Zum Aktivieren den Anthropic-Schlüssel auf dem
        Server hinterlegen und Kinly neu starten.
      </p>
      <p v-if="pip.loading.value" class="chat-note" role="status">
        Unterhaltung wird geladen …
      </p>
      <div v-else-if="pip.error.value" class="chat-note error" role="alert">
        <CircleAlert aria-hidden="true" />
        <span>{{ pip.error.value.message }}</span>
        <button type="button" @click="pip.retry()">
          <RefreshCw aria-hidden="true" /> Erneut laden
        </button>
      </div>
      <div
        v-for="(m, n) in pip.messages.value"
        :key="m.id ?? n"
        class="message"
      >
        <p
          v-if="m.body || m.mine"
          :class="{
            mine: m.mine,
            failed: m.status === 'error',
            sending: m.mine && m.status === 'pending',
          }"
        >
          <span v-if="m.status === 'error' && !m.mine" class="sr-only"
            >Fehler:
          </span>
          {{ m.body }}
        </p>
        <ul v-if="m.files?.length" class="files" aria-label="Dokumente">
          <li v-for="file in m.files" :key="file.url">
            <a :href="file.url" :download="file.name" class="file">
              <span class="file-kind" aria-hidden="true">{{
                fileKind(file.name)
              }}</span>
              <span class="file-name">{{ file.name }}</span>
              <small>{{ fileSize(file.size) }}</small>
              <Download aria-hidden="true" />
              <span class="sr-only">herunterladen</span>
            </a>
          </li>
        </ul>
        <div
          v-if="m.proposal"
          class="proposal"
          :class="m.proposal.state"
          role="group"
          :aria-label="'Vorschlag: ' + m.proposal.summary"
        >
          <CalendarCheck aria-hidden="true" />
          <div>
            <strong>{{ m.proposal.summary }}</strong>
            <small>{{ states[m.proposal.state] }}</small>
          </div>
          <div v-if="m.proposal.state === 'pending'" class="proposal-actions">
            <button
              type="button"
              :disabled="pip.deciding?.value"
              @click="pip.decide(m.id, false)"
            >
              Verwerfen
            </button>
            <button
              type="button"
              class="primary"
              :disabled="pip.deciding?.value"
              @click="pip.decide(m.id, true)"
            >
              Übernehmen
            </button>
          </div>
          <RouterLink
            v-else-if="m.proposal.state === 'confirmed'"
            :to="
              m.proposal.resource === 'tasks'
                ? '/aufgaben'
                : { path: '/kalender', query: { datum: m.proposal.day ?? day } }
            "
            class="more"
            >{{
              m.proposal.resource === "tasks"
                ? "Zu den Aufgaben"
                : "Zum Kalender"
            }}
            <ArrowRight aria-hidden="true"
          /></RouterLink>
        </div>
        <div v-if="m.to" class="answer">
          <template v-for="entry in m.entries" :key="entry.id">
            <RouterLink
              v-if="items.some((i) => i.id === entry.id)"
              :to="detail(entry)"
              class="row"
              >{{ entry.emoji }} {{ entry.title }}
              <small>{{
                entry.day
                  ? entry.allDay
                    ? "Ganztags"
                    : clock(entry.time)
                  : entry.done
                    ? "Erledigt"
                    : (family[entry.person] ?? "Alle")
              }}</small></RouterLink
            >
          </template>
          <RouterLink :to="m.to" class="more"
            >{{ m.label }} <ArrowRight
          /></RouterLink>
        </div>
      </div>
      <p v-if="pip.thinking.value" class="typing" role="status">
        <span class="sr-only">Pip schreibt …</span>
        <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
      </p>
    </div>
    <div class="suggestions" aria-label="Vorschläge">
      <button
        v-for="q in prompts"
        :key="q"
        type="button"
        :disabled="
          pip.thinking.value || pip.sending.value || !pip.enabled.value
        "
        @click="ask(q)"
      >
        {{ q }}
      </button>
    </div>
    <ChatComposer :session="pip" />
  </section>
</template>
