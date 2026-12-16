<script setup>
import { currentParent } from "@/stores/session";
import { computed, ref, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  Plus,
  ArrowRight,
  Check,
  Ellipsis,
  Pencil,
  Trash2,
  CalendarDays,
  PanelRight,
} from "@lucide/vue";
import { tasks, toggle, removeItem, addItem } from "@/stores/items";
import { notify } from "@/stores/ui";
import { detail } from "@/router/navigation";
import { dateLabel } from "@/utils/dates";
import BasePopover from "@/components/ui/BasePopover.vue";
import MemberPicker from "@/components/family/MemberPicker.vue";
const props = defineProps({ preview: Boolean });
const route = useRoute(),
  router = useRouter();
const list = computed(tasks);
const visibleTasks = computed(() =>
  props.preview ? list.value.slice(0, 4) : list.value,
);
const done = computed(() => list.value.filter((i) => i.done).length);
const name = ref(""),
  adding = ref(false),
  field = ref(),
  editing = ref(null);
async function focus() {
  adding.value = true;
  await nextTick();
  field.value?.focus();
}
function add() {
  const title = name.value.trim();
  if (!title) return;
  addItem({ title, person: currentParent.value?.person ?? 0 });
  name.value = "";
  notify("Aufgabe hinzugefügt");
  if (props.preview) adding.value = false;
  else focus();
}
function rename(i, e) {
  i.title = e.target.value.trim() || i.title;
  editing.value = null;
}
function erase(i) {
  removeItem(i);
  if (route.params.id === String(i.id)) router.replace("/aufgaben");
}
</script>
<template>
  <article>
    <div class="heading">
      <h2>Familienaufgaben</h2>
      <span class="progress"
        ><b
          :style="{ '--done': `${(done / (list.length || 1)) * 360}deg` }"
        />{{ done }}/{{ list.length }}</span
      >
      <button
        v-if="preview"
        class="circle"
        aria-label="Aufgabe hinzufügen"
        @click="focus"
      >
        <Plus />
      </button>
    </div>
    <form v-if="adding || !preview" class="quick" @submit.prevent="add">
      <Plus /><input
        ref="field"
        v-model="name"
        placeholder="Aufgabe hinzufügen"
        aria-label="Aufgabe hinzufügen"
        @keydown.esc="
          adding = false;
          name = '';
        "
      />
      <button
        class="circle primary"
        :disabled="!name.trim()"
        aria-label="Hinzufügen"
      >
        <ArrowRight />
      </button>
    </form>
    <div class="rows">
      <div
        v-for="i in visibleTasks"
        :key="i.id"
        class="row task"
        :class="{ done: i.done, chosen: route.params.id === String(i.id) }"
      >
        <button
          class="check"
          :aria-label="'Erledigt: ' + i.title"
          :aria-pressed="!!i.done"
          @click="toggle(i)"
        >
          <Check v-if="i.done" />
        </button>
        <input
          v-if="editing === i.id"
          :ref="(el) => el?.focus()"
          class="rename"
          :value="i.title"
          aria-label="Titel"
          @blur="rename(i, $event)"
          @keydown.enter="$event.target.blur()"
          @keydown.esc="
            $event.target.value = i.title;
            $event.target.blur();
          "
        />
        <RouterLink v-else class="label" :to="detail(i)">
          {{ i.title }}
        </RouterLink>
        <label v-if="!preview || i.due" class="due"
          ><span v-if="i.due">{{ dateLabel(i.due) }}</span
          ><CalendarDays v-else /><input
            type="date"
            v-model="i.due"
            aria-label="Fällig am"
            @click="$event.target.showPicker?.()"
        /></label>
        <MemberPicker v-model="i.person" />
        <BasePopover
          v-if="!preview"
          :label="'Optionen: ' + i.title"
          trigger="options"
        >
          <template #icon><Ellipsis /></template>
          <button @click="editing = i.id"><Pencil /> Umbenennen</button>
          <RouterLink :to="detail(i)"><PanelRight /> Details</RouterLink>
          <button @click="erase(i)"><Trash2 /> Löschen</button>
        </BasePopover>
      </div>
      <button v-if="!list.length" class="empty" @click="focus">
        Noch keine Aufgaben. Aufgabe hinzufügen
      </button>
    </div>
    <RouterLink v-if="preview" class="more" to="/aufgaben"
      >Alle Aufgaben <ArrowRight
    /></RouterLink>
  </article>
</template>
