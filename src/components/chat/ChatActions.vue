<script setup>
import { computed, nextTick, ref } from "vue";
import { Ellipsis, Pencil, Trash2 } from "@lucide/vue";
import BasePopover from "@/components/ui/BasePopover.vue";
const { pip, current, locked } = defineProps({
  pip: { type: Object, required: true },
  current: { type: Object, required: true },
  locked: Boolean,
});
const dialog = ref();
const field = ref();
const deleting = ref(false);
const title = ref("");
const target = ref("");
const invalid = computed(
  () => locked || (deleting.value ? pip.thinking.value : !title.value.trim()),
);
async function edit(remove) {
  target.value = current.id;
  title.value = current.title;
  deleting.value = remove;
  await nextTick();
  dialog.value.showModal();
  field.value?.select();
}
async function submit() {
  if (invalid.value) return;
  const ok = deleting.value
    ? await pip.remove(target.value)
    : await pip.rename(target.value, title.value);
  dialog.value?.close();
  if (ok) document.getElementById("pip-thread")?.focus();
}
</script>
<template>
  <BasePopover label="Chat verwalten" trigger="circle">
    <template #icon><Ellipsis /></template>
    <button type="button" :disabled="locked" @click="edit(false)">
      <Pencil /> Umbenennen
    </button>
    <button
      type="button"
      class="chat-danger"
      :disabled="locked || pip.thinking.value"
      @click="edit(true)"
    >
      <Trash2 /> Chat löschen
    </button>
  </BasePopover>
  <dialog
    ref="dialog"
    class="chat-dialog"
    aria-labelledby="chat-action"
    @keydown.esc.stop
    @cancel="pip.changing.value && $event.preventDefault()"
  >
    <form @submit.prevent="submit">
      <h2 id="chat-action">{{ deleting ? "Chat löschen?" : "Chat umbenennen" }}</h2>
      <p v-if="deleting">
        „{{ title }}“ mit allen Nachrichten und Dateien aus Kinly löschen? Bereits
        übernommene Termine und Aufgaben bleiben erhalten.
      </p>
      <label v-else
        >Chatname<input ref="field" v-model="title" maxlength="80" required autofocus
      /></label>
      <div>
        <button type="button" :disabled="pip.changing.value" @click="dialog.close()">
          Abbrechen
        </button>
        <button :class="deleting ? 'chat-delete' : 'primary'" :disabled="invalid">
          {{ deleting ? "Löschen" : "Speichern" }}
        </button>
      </div>
    </form>
  </dialog>
</template>
