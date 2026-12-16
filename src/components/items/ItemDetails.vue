<script setup>
import { currentParent } from "@/stores/session";
import { computed, ref, onMounted } from "vue";
import { useRoute } from "vue-router";
import { Trash2, Check } from "@lucide/vue";
import {
  items,
  addItem,
  eventIcons,
  removeItem,
  toggle,
  serverMode,
} from "@/stores/items";
import { useEventDraft, useEventWrite } from "@/composables/useGoogleCalendar";
import { family } from "@/stores/family";
import { notify } from "@/stores/ui";
import { useDay } from "@/composables/useDay";
import MemberPicker from "@/components/family/MemberPicker.vue";
const route = useRoute(),
  emit = defineEmits(["close"]);
const { day } = useDay();
const event = route.name === "Termin",
  fresh = route.params.id === "neu";
const kind = event ? "Termin" : "Aufgabe";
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
async function save() {
  item.value.title = title.value.value.trim();
  if (remote) {
    if (!item.value.title || !(await write(item.value))) return;
  } else if (fresh) {
    if (!draft.value.title.trim()) return;
    addItem(draft.value);
    notify(kind + " erstellt");
  }
  emit("close", item.value.day);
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
    <h2>{{ kind }}{{ fresh ? " erstellen" : "" }}</h2>
    <label
      >Titel<input
        ref="title"
        :value="item.title"
        required
        pattern=".*\S.*"
        @change="change($event, 'title')"
        @input="
          (fresh || $event.target.value.trim()) &&
          (item.title = $event.target.value)
        "
    /></label>
    <template v-if="event">
      <div class="choices">
        <button
          v-for="icon in eventIcons"
          :key="icon"
          type="button"
          :class="{ selected: item.emoji === icon }"
          @click="item.emoji = icon"
        >
          {{ icon }}
        </button>
      </div>
      <label
        >Datum<input
          type="date"
          required
          :value="item.day"
          @change="change($event, 'day')"
      /></label>
      <label v-if="!item.allDay"
        >Uhrzeit<input
          type="time"
          required
          :value="item.time"
          @change="change($event, 'time')"
      /></label>
      <label v-if="remote && !item.allDay"
        >Dauer in Minuten<input
          type="number"
          min="1"
          max="525600"
          required
          v-model.number="item.duration"
      /></label>
      <label v-if="remote" class="row"
        >Ganztägig<input
          type="checkbox"
          v-model="item.allDay"
          @change="item.duration = item.allDay ? 1440 : 60"
      /></label>
    </template>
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
    <button class="pill primary" :disabled="isLoading">
      {{ fresh ? kind + " erstellen" : "Fertig" }}
    </button>
    <button type="button" v-if="!fresh" :disabled="isLoading" @click="erase">
      <Trash2 /> Löschen
    </button>
  </form>
  <p v-else-if="saved?.isPending.value">Termin wird geladen …</p>
  <p v-else>{{ saved?.error.value?.message || "Eintrag nicht gefunden." }}</p>
</template>
