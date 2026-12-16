<script setup>
import { computed, ref, nextTick, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  Plus,
  Minus,
  ArrowRight,
  Check,
  Ellipsis,
  Pencil,
  Trash2,
  CalendarDays,
  PanelRight,
} from "@lucide/vue";
import { tasks, toggle, removeItem, addListItem } from "@/stores/items";
import { notify } from "@/stores/ui";
import { detail } from "@/router/navigation";
import { dateLabel } from "@/utils/dates";
import { categories, category } from "@/utils/shopping";
import BasePopover from "@/components/ui/BasePopover.vue";
import MemberPicker from "@/components/family/MemberPicker.vue";
const props = defineProps({ preview: Boolean, shopping: Boolean });
const route = useRoute(),
  router = useRouter();
const list = computed(() => tasks(props.shopping));
const done = computed(() => list.value.filter((i) => i.done).length);
const name = ref(""),
  adding = ref(false),
  field = ref(),
  editing = ref(null);
const kind = computed(() => (props.shopping ? "Artikel" : "Aufgabe"));
const groups = computed(() => {
  if (!props.shopping)
    return [
      { name: "", rows: list.value.slice(0, props.preview ? 4 : undefined) },
    ];
  return [...categories, "Eingekauft"]
    .map((name) => ({
      name,
      rows: list.value.filter(
        (i) => (i.done ? "Eingekauft" : category(i)) === name,
      ),
    }))
    .filter((g) => g.rows.length);
});
const suggestions = computed(() =>
  [
    ...new Set([
      ...list.value.filter((i) => i.done).map((i) => i.title),
      "Bananen",
      "Joghurt",
      "Tomaten",
      "Nudeln",
      "Käse",
      "Wasser",
    ]),
  ]
    .filter(
      (t) =>
        !list.value.some(
          (i) => !i.done && i.title.toLowerCase() === t.toLowerCase(),
        ),
    )
    .slice(0, 5),
);
async function focus() {
  adding.value = true;
  await nextTick();
  field.value?.focus();
}
watch(
  () => route.query.neu,
  (value) => {
    if (value) focus();
  },
  { immediate: true },
);
function add(value) {
  const title = value.trim();
  if (!title) return;
  addListItem(title, props.shopping);
  name.value = "";
  notify(kind.value + " hinzugefügt");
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
  <article :class="{ shopping }">
    <div class="heading">
      <h2>{{ shopping ? "Einkaufsliste" : "Familienaufgaben" }}</h2>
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
    <form v-if="adding || !preview" class="quick" @submit.prevent="add(name)">
      <Plus /><input
        ref="field"
        v-model="name"
        :placeholder="kind + ' hinzufügen'"
        :aria-label="kind + ' hinzufügen'"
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
    <div v-if="shopping" class="suggestions">
      <button v-for="s in suggestions" :key="s" @click="add(s)">
        + {{ s }}
      </button>
    </div>
    <div class="rows">
      <template v-for="group in groups" :key="group.name">
        <h3 v-if="shopping">{{ group.name }}</h3>
        <div
          v-for="i in group.rows"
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
          <RouterLink v-else-if="!shopping" class="label" :to="detail(i)">{{
            i.title
          }}</RouterLink>
          <button v-else class="label" @click="editing = i.id">
            {{ i.title }}
          </button>
          <template v-if="shopping && !i.done">
            <div class="quantity">
              <button
                :disabled="!(i.qty > 1)"
                aria-label="Weniger"
                @click="i.qty--"
              >
                <Minus /></button
              >{{ i.qty || 1
              }}<button aria-label="Mehr" @click="i.qty = (i.qty || 1) + 1">
                <Plus />
              </button>
            </div>
          </template>
          <label v-else-if="!shopping && (!preview || i.due)" class="due"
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
            <RouterLink v-if="!shopping" :to="detail(i)"
              ><PanelRight /> Details</RouterLink
            >
            <button @click="erase(i)"><Trash2 /> Löschen</button>
            <template v-if="shopping"
              ><strong>Kategorie</strong
              ><button v-for="c in categories" :key="c" @click="i.category = c">
                {{ c }}<Check v-if="category(i) === c" /></button
            ></template>
          </BasePopover>
        </div>
      </template>
      <button v-if="!list.length" class="empty" @click="focus">
        Noch nichts auf der Liste. {{ kind }} hinzufügen
      </button>
    </div>
    <RouterLink v-if="preview" class="more" to="/aufgaben"
      >Alle Aufgaben <ArrowRight
    /></RouterLink>
  </article>
</template>
