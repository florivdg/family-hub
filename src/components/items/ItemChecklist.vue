<script setup lang="ts">
import { today } from "@/stores/clock";
import { taskLists } from "@/utils/taskList";
import TaskRow from "@/components/items/TaskRow.vue";
import { currentParent } from "@/stores/session";
import { computed, ref, nextTick, useTemplateRef } from "vue";
import { Plus, ArrowRight } from "@lucide/vue";
import { tasks, addItem } from "@/stores/items";
const props = defineProps({ preview: Boolean });
const list = computed(tasks);
const filters = { all: "Alle", open: "Offen", mine: "Für mich", due: "Bis heute" };
const filter = ref<keyof typeof filters>("all");
const lists = computed(() => taskLists(list.value, assignee.value, today.value));
const visibleTasks = computed(
  () => lists.value[props.preview ? "preview" : filter.value],
);
const emptyLabels = {
  all: "",
  open: "Alles geschafft! Neue Aufgabe hinzufügen",
  mine: "Für dich ist gerade nichts offen.",
  due: "Heute ist nichts mehr fällig.",
};
const emptyText = computed(() => {
  if (!list.value.length) return "Noch keine Aufgaben. Aufgabe hinzufügen";
  return emptyLabels[props.preview ? "open" : filter.value];
});
const done = computed(() => list.value.filter((i) => i.done).length);
const name = ref(""),
  adding = ref(false),
  field = useTemplateRef<HTMLInputElement>("field");
async function focus() {
  adding.value = true;
  await nextTick();
  field.value?.focus();
}
const assignee = computed(() => currentParent.value?.person ?? 0);
const progress = computed(() => (done.value / (list.value.length || 1)) * 360 + "deg");

function add() {
  const title = name.value.trim();
  if (!title) return;
  addItem({ title, person: assignee.value });
  if (filter.value === "due") filter.value = "open";
  name.value = "";
  if (props.preview) adding.value = false;
  else void focus();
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
        maxlength="200"
        v-model="name"
        placeholder="Aufgabe hinzufügen"
        aria-label="Aufgabe hinzufügen"
        @keydown.esc="
          adding = false;
          name = '';
        "
      />
      <button class="circle primary" :disabled="!name.trim()" aria-label="Hinzufügen">
        <ArrowRight />
      </button>
    </form>
    <div v-if="!preview" class="task-filters" role="group" aria-label="Aufgaben filtern">
      <button
        v-for="(label, id) in filters"
        :key="id"
        :aria-pressed="filter === id"
        @click="filter = id"
      >
        {{ label }}
      </button>
    </div>
    <div class="rows">
      <TaskRow v-for="i in visibleTasks" :key="i.id" :item="i" :preview="preview" />
      <button v-if="!visibleTasks.length" class="empty" @click="focus">
        {{ emptyText }}
      </button>
    </div>
    <RouterLink v-if="preview" class="more" to="/aufgaben"
      >Alle Aufgaben <ArrowRight
    /></RouterLink>
  </article>
</template>
