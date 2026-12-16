<script setup>
import PipUsage from "@/components/PipUsage.vue";
import InstallApp from "@/components/InstallApp.vue";
import { ChevronRight } from "@lucide/vue";
import { dark } from "@/stores/ui";
import { currentParent } from "@/stores/session";
import AccountSecurity from "@/components/auth/AccountSecurity.vue";
import WallLinks from "@/components/WallLinks.vue";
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
      <RouterLink class="row" to="/pip">Chat mit Pip <ChevronRight /></RouterLink>
      <InstallApp v-if="currentParent" />
    </div>
  </article>
  <template v-if="currentParent">
    <WallLinks />
    <AccountSecurity />
    <PipUsage />
  </template>
</template>
