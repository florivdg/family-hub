<script setup lang="ts">
import { detail } from "@/router/navigation";
import TaskDueDate from "./TaskDueDate.vue";
import BasePopover from "@/components/ui/BasePopover.vue";
import MemberPicker from "@/components/family/MemberPicker.vue";
import { ref, useTemplateRef, watchPostEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Check, Ellipsis, Pencil, Trash2, PanelRight } from "@lucide/vue";
import { toggle, removeItem } from "@/stores/items";
const route = useRoute(),
  router = useRouter();
const props = defineProps<{
  item: {
    id: string | number;
    title: string;
    person: number;
    done?: boolean;
    due?: string;
  };
  preview?: boolean;
}>();
const editing = ref(false);
const editor = useTemplateRef<HTMLInputElement>("editor");
watchPostEffect(() => editor.value?.focus());
function rename() {
  const title = editor.value?.value.trim();
  if (title) props.item.title = title;
  editing.value = false;
}
function cancelRename() {
  if (!editor.value) return;
  editor.value.value = props.item.title;
  editor.value.blur();
}
function erase() {
  removeItem(props.item);
  if (route.params.id === String(props.item.id)) void router.replace("/aufgaben");
}
</script>
<template>
  <div
    class="row task"
    :class="{ done: item.done, chosen: route.params.id === String(item.id) }"
  >
    <button
      class="check"
      :aria-label="'Erledigt: ' + item.title"
      :aria-pressed="!!item.done"
      @click="toggle(item)"
    >
      <Check v-if="item.done" />
    </button>
    <input
      v-if="editing"
      ref="editor"
      maxlength="200"
      class="rename"
      :value="item.title"
      aria-label="Titel"
      @blur="rename"
      @keydown.enter="editor?.blur()"
      @keydown.esc="cancelRename"
    />
    <RouterLink v-else class="label" :to="detail(item)">
      {{ item.title }}
    </RouterLink>
    <TaskDueDate v-if="!preview || item.due" v-model="item.due" />
    <MemberPicker v-model="item.person" />
    <BasePopover v-if="!preview" :label="'Optionen: ' + item.title" trigger="options">
      <template #icon><Ellipsis /></template>
      <button @click="editing = true"><Pencil /> Umbenennen</button>
      <RouterLink :to="detail(item)"><PanelRight /> Details</RouterLink>
      <button @click="erase"><Trash2 /> Löschen</button>
    </BasePopover>
  </div>
</template>
