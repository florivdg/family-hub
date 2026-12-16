<script setup>
import { ref, useId } from "vue";
defineProps({ label: String, trigger: String });
const emit = defineEmits(["open"]);
const id = useId(),
  anchor = ref(),
  box = ref();
function position(e) {
  if (e.newState !== "open") return;
  emit("open");
  const r = anchor.value.getBoundingClientRect(),
    el = box.value;
  el.style.left = `${Math.max(10, Math.min(r.left, innerWidth - el.offsetWidth - 12))}px`;
  el.style.top = `${r.bottom + el.offsetHeight + 12 > innerHeight ? Math.max(8, r.top - el.offsetHeight - 6) : r.bottom + 6}px`;
}
</script>
<template>
  <button
    type="button"
    ref="anchor"
    :class="trigger"
    :aria-label="label"
    :popovertarget="id"
  >
    <slot name="icon" />
  </button>
  <div
    ref="box"
    :id="id"
    popover
    class="pop"
    @toggle="position"
    @click.capture="box.hidePopover()"
  >
    <slot />
  </div>
</template>
