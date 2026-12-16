<script setup>
import { ChevronRight } from "@lucide/vue";
import { dark } from "@/stores/ui";
</script>
<template>
  <article>
    <h2>Persönlich</h2>
    <div class="rows">
      <label class="row"
        >Dunkelmodus<input type="checkbox" role="switch" v-model="dark"
      /></label>
      <RouterLink class="row" to="/familie"
        >Familie verwalten <ChevronRight
      /></RouterLink>
      <RouterLink class="row" to="/pip"
        >Chat mit Pip <ChevronRight
      /></RouterLink>
    </div>
  </article>
</template>
