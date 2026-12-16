<script setup>
import { currentParent } from "@/stores/session";
import { computed, ref, onMounted } from "vue";
import { useRoute } from "vue-router";
import { Trash2, Check } from "@lucide/vue";
import { items, addItem, removeItem, toggle } from "@/stores/items";
import { serverMode } from "@/config";
import { useEventDraft, useEventWrite } from "@/composables/useGoogleCalendar";
import { family } from "@/stores/family";
import { notify } from "@/stores/ui";
import { useDay } from "@/composables/useDay";
import EventFields from "./EventFields.vue";
import MemberPicker from "@/components/family/MemberPicker.vue";
const route = useRoute(),
  emit = defineEmits(["close"]);
const { day } = useDay();
const event = route.name === "Termin",
  fresh = route.params.id === "neu";
const kind = event ? "Termin" : "Aufgabe";
const heading = fresh ? kind + " erstellen" : kind;
const saveLabel = fresh ? heading : "Fertig";
const remote = event && serverMode;
const saved = remote && !fresh ? useEventDraft(route.params.id) : null;
const { write, isLoading } = useEventWrite();
const title = ref();
const draft = ref({
  title: "",
  person: family[route.query.person]
    ? Number(route.query.person)
    : (currentParent.value?.person ?? 0),
  ...(event
    ? {
        day: day.value,
        time: route.query.zeit || "09:00",
        emoji: "📅",
        duration: 60,
      }
    : {}),
});
const item = computed(() =>
  fresh
    ? draft.value
    : saved
      ? saved.draft.value
      : items.value.find(
          (i) => String(i.id) === route.params.id && !!i.day === event,
        ),
);
onMounted(() => {
  if (fresh) title.value?.focus();
});
function inputTitle(e) {
  if (fresh || e.target.value.trim()) item.value.title = e.target.value;
}
function saveLocal() {
  if (!fresh) return true;
  addItem(draft.value);
  notify(kind + " erstellt");
  return true;
}
const loadMessage = computed(() =>
  saved?.isPending.value
    ? "Termin wird geladen …"
    : saved?.error.value?.message || "Eintrag nicht gefunden.",
);
async function save() {
  item.value.title = title.value.value.trim();
  if (!item.value.title) return;
  const ok = remote ? await write(item.value) : saveLocal();
  if (ok) emit("close", item.value.day);
}
async function erase() {
  if (remote) {
    if (!window.confirm("Termin aus dem Familienkalender löschen?")) return;
    if (!(await write(item.value, true))) return;
  } else removeItem(item.value);
  emit("close");
}
function change(e, key) {
  const val = e.target.value.trim();
  if (val || fresh) item.value[key] = val;
  else e.target.value = item.value[key];
}
</script>
<template>
  <form v-if="item" class="editor" @submit.prevent="save">
    <div class="editor-title">
      <h2>{{ heading }}</h2>
      <button class="pill primary" :disabled="isLoading">Speichern</button>
    </div>
    <label
      >Titel<input
        ref="title"
        :value="item.title"
        required
        pattern=".*\S.*"
        @change="change($event, 'title')"
        @input="inputTitle"
    /></label>
    <EventFields v-if="event" :item="item" :remote="remote" @change="change" />
    <template v-else>
      <button
        type="button"
        class="row task"
        :class="{ done: item.done }"
        @click="toggle(item)"
      >
        <span class="check"><Check v-if="item.done" /></span
        >{{ item.done ? "Erledigt" : "Als erledigt markieren" }}
      </button>
      <label>Fällig am<input type="date" v-model="item.due" /></label>
    </template>
    <div class="row">Zuständig <MemberPicker v-model="item.person" full /></div>
    <label
      >Notizen<textarea
        v-model="item.notes"
        rows="4"
        placeholder="Notiz hinzufügen …"
      />
    </label>
    <button class="pill primary editor-submit" :disabled="isLoading">
      {{ saveLabel }}
    </button>
    <button type="button" v-if="!fresh" :disabled="isLoading" @click="erase">
      <Trash2 /> Löschen
    </button>
  </form>
  <p v-else>{{ loadMessage }}</p>
</template>
