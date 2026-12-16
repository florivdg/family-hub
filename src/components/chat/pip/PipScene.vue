<script setup>
import { TresCanvas } from "@tresjs/core";
import PipModel from "./PipModel.vue";
defineProps({ gaze: { type: Object, required: true }, active: Boolean });
defineEmits(["ready", "error"]);
</script>
<template>
  <TresCanvas
    alpha
    antialias
    :clear-alpha="0"
    :dpr="[1, 1.5]"
    power-preference="low-power"
    :tone-mapping="0"
    @error="$emit('error')"
  >
    <TresPerspectiveCamera :args="[24, 1, 0.1, 20]" :position="[0, 0, 5.8]" />
    <PipModel :gaze="gaze" :active="active" @ready="$emit('ready')" />
  </TresCanvas>
</template>
