<script setup>
defineOptions({ inheritAttrs: false });
const attrs = defineProps({
  name: String,
  autocomplete: { type: String, default: "current-password" },
  minlength: String,
  maxlength: String,
  autofocus: Boolean,
});
const password = defineModel({ type: String, required: true });
</script>
<template>
  <label class="auth-field"
    ><slot /><input v-model="password" type="password" v-bind="attrs" required
  /></label>
</template>
