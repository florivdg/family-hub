<script setup>
import { family } from "@/stores/family";
import { personColor } from "@/utils/calendarDisplay";
defineProps({ person: Number });
</script>
<template>
  <span class="avatars">
    <template
      v-for="p in person === -1 ? family.map((_, n) => n) : [person]"
      :key="p"
    >
      <img
        v-if="p < 4"
        :src="`/${p}.jpg`"
        :alt="family[p]"
        :title="family[p]"
      />
      <b v-else :style="{ background: personColor(p) }" :title="family[p]">{{
        family[p]?.[0]
      }}</b>
    </template>
  </span>
</template>
