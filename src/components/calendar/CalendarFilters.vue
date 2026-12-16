<script setup lang="ts">
import { Users, ChevronDown } from "@lucide/vue";
import BasePopover from "@/components/ui/BasePopover.vue";
import { family } from "@/stores/family";
import { personColor } from "@/utils/calendarDisplay";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import { computed } from "vue";
import {
  calendarModes,
  type CalendarMode,
  type CalendarUpdate,
} from "@/composables/useCalendar";
const props = defineProps<{
  mode: CalendarMode;
  person: number | null;
  compact?: boolean;
}>();
defineEmits<{ update: [query: CalendarUpdate] }>();
const personLabel = computed(() =>
  props.person === null ? "Alle" : (family[props.person] ?? "Alle"),
);
</script>
<template>
  <div class="calendar-tools">
    <div class="segments">
      <button
        v-for="v in calendarModes"
        :key="v"
        :aria-pressed="v === mode"
        :class="{ selected: v === mode }"
        @click="$emit('update', { ansicht: v })"
      >
        {{ v }}
      </button>
    </div>
    <BasePopover
      v-if="compact"
      :label="'Filtern: ' + personLabel"
      trigger="person-filter"
    >
      <template #icon
        ><Users v-if="person === null" /><MemberAvatar v-else :person="person" /><span>{{
          personLabel
        }}</span
        ><ChevronDown
      /></template>
      <button
        :class="{ selected: person === null }"
        @click="$emit('update', { person: undefined })"
      >
        <Users />Alle
      </button>
      <button
        v-for="(name, n) in family"
        :aria-label="name"
        :key="n"
        :class="{ selected: person === n }"
        @click="$emit('update', { person: n })"
      >
        <MemberAvatar :person="n" />{{ name }}
      </button>
    </BasePopover>
    <div v-else class="filters">
      <button
        :class="{ selected: person === null }"
        @click="$emit('update', { person: undefined })"
      >
        Alle
      </button>
      <button
        v-for="(p, n) in family"
        :key="n"
        :class="{ selected: person === n }"
        :style="{ '--person': personColor(n) }"
        :aria-label="p"
        @click="$emit('update', { person: person === n ? undefined : n })"
      >
        <MemberAvatar :person="n" />
      </button>
    </div>
  </div>
</template>
