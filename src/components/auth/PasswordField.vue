<script setup>
defineOptions({ inheritAttrs: false });
const password = defineModel({ type: String, required: true });
</script>
<template>
  <label class="auth-field"
    ><slot /><input
      v-model="password"
      type="password"
      autocomplete="current-password"
      required
      v-bind="$attrs"
  /></label>
</template>
