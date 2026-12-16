<script setup>
defineProps({ busy: Boolean, danger: Boolean });
defineEmits(["cancel"]);
</script>
<template>
  <div class="auth-actions">
    <button
      type="submit"
      class="compact"
      :class="danger ? 'auth-danger' : 'auth-primary'"
      :disabled="busy"
    >
      <slot />
    </button>
    <button
      class="auth-link"
      type="button"
      :disabled="busy"
      @click="$emit('cancel')"
    >
      Abbrechen
    </button>
  </div>
</template>
