<script setup>
import BasePopover from "@/components/ui/BasePopover.vue";
import MemberAvatar from "./MemberAvatar.vue";
import { family } from "@/stores/family";
defineProps({ full: Boolean });
const person = defineModel({ type: Number, required: true });
</script>
<template>
  <BasePopover
    :label="'Zuständig: ' + (family[person] ?? 'Alle')"
    trigger="assign"
  >
    <template #icon
      ><MemberAvatar :person="person" /><span v-if="full">{{
        family[person] ?? "Alle"
      }}</span></template
    >
    <button type="button" v-for="(p, n) in family" :key="n" @click="person = n">
      <MemberAvatar :person="n" />{{ p }}
    </button>
    <button type="button" @click="person = -1">Alle</button>
  </BasePopover>
</template>
