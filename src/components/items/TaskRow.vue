<script setup>
import { detail } from "@/router/navigation";
import TaskDueDate from "./TaskDueDate.vue";
import BasePopover from "@/components/ui/BasePopover.vue";
import MemberPicker from "@/components/family/MemberPicker.vue";
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Check, Ellipsis, Pencil, Trash2, PanelRight } from "@lucide/vue";
import { toggle, removeItem } from "@/stores/items";
const route = useRoute(),
  router = useRouter();
defineProps({ item: Object, preview: Boolean });
const editing = ref(false);
function rename(item, e) {
  item.title = e.target.value.trim() || item.title;
  editing.value = false;
}
function erase(item) {
  removeItem(item);
  if (route.params.id === String(item.id)) router.replace("/aufgaben");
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
      :ref="(el) => el?.focus()"
      class="rename"
      :value="item.title"
      aria-label="Titel"
      @blur="rename(item, $event)"
      @keydown.enter="$event.target.blur()"
      @keydown.esc="
        $event.target.value = item.title;
        $event.target.blur();
      "
    />
    <RouterLink v-else class="label" :to="detail(item)">
      {{ item.title }}
    </RouterLink>
    <TaskDueDate v-if="!preview || item.due" v-model="item.due" />
    <MemberPicker v-model="item.person" />
    <BasePopover
      v-if="!preview"
      :label="'Optionen: ' + item.title"
      trigger="options"
    >
      <template #icon><Ellipsis /></template>
      <button @click="editing = true"><Pencil /> Umbenennen</button>
      <RouterLink :to="detail(item)"><PanelRight /> Details</RouterLink>
      <button @click="erase(item)"><Trash2 /> Löschen</button>
    </BasePopover>
  </div>
</template>
