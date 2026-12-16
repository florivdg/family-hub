<script setup>
import TaskRow from "@/components/items/TaskRow.vue";
import { currentParent } from "@/stores/session";
import { computed, ref, nextTick } from "vue";
import { Plus, ArrowRight } from "@lucide/vue";
import { tasks, addItem } from "@/stores/items";
import { notify } from "@/stores/ui";
const props = defineProps({ preview: Boolean });
const list = computed(tasks);
const visibleTasks = computed(() =>
  props.preview ? list.value.slice(0, 4) : list.value,
);
const done = computed(() => list.value.filter((i) => i.done).length);
const name = ref(""),
  adding = ref(false),
  field = ref();
async function focus() {
  adding.value = true;
  await nextTick();
  field.value?.focus();
}
const assignee = computed(() => currentParent.value?.person ?? 0);
const progress = computed(
  () => (done.value / (list.value.length || 1)) * 360 + "deg",
);

function add() {
  const title = name.value.trim();
  if (!title) return;
  addItem({ title, person: assignee.value });
  name.value = "";
  notify("Aufgabe hinzugefügt");
  if (props.preview) adding.value = false;
  else focus();
}
</script>
<template>
  <article>
    <div class="heading">
      <h2>Familienaufgaben</h2>
      <span class="progress"
        ><b :style="{ '--done': progress }" />{{ done }}/{{ list.length }}</span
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
      <TaskRow
        v-for="i in visibleTasks"
        :key="i.id"
        :item="i"
        :preview="preview"
      />
      <button v-if="!list.length" class="empty" @click="focus">
        Noch keine Aufgaben. Aufgabe hinzufügen
      </button>
    </div>
    <RouterLink v-if="preview" class="more" to="/aufgaben"
      >Alle Aufgaben <ArrowRight
    /></RouterLink>
  </article>
</template>
