<script setup>
import { family } from "@/stores/family";
import { personColor } from "@/utils/calendarDisplay";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
defineProps({ mode: String, person: Number });
defineEmits(["update"]);
</script>
<template>
  <div class="calendar-tools">
    <div class="segments">
      <button
        v-for="v in ['Tag', 'Woche', 'Monat']"
        :key="v"
        :class="{ selected: v === mode }"
        @click="$emit('update', { ansicht: v })"
      >
        {{ v }}
      </button>
    </div>
    <div class="filters">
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
