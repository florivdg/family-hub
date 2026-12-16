<script setup>
import {
  defineAsyncComponent,
  ref,
  onMounted,
  onUnmounted,
  watch,
  computed,
  onErrorCaptured,
} from "vue";

const PipScene = defineAsyncComponent(() => import("./pip/PipScene.vue"));
const props = defineProps({
  followCursor: Boolean,
  decorative: Boolean,
  label: { type: String, default: "Mit Pip chatten" },
  reaction: Number,
  jumpPose: Function,
  resting: Boolean,
});
defineEmits(["click"]);
const button = ref();
const visible = ref(false);
const foreground = ref(!document.hidden);
const loaded = ref(false);
const ready = ref(false);
const failed = ref(false);
const gaze = { x: 0, y: 0 };
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const still = ref(motion.matches);
const active = computed(
  () => visible.value && foreground.value && !still.value && !failed.value,
);
let observer;

// Keep the preview in place while the page loads. Once mounted, keep the
// context across short scrolls rather than compiling the shaders again.
watch(active, (enabled, _, cleanup) => {
  if (!enabled) {
    resetGaze();
    return;
  }
  window.addEventListener("pointermove", look, { passive: true });
  window.addEventListener("blur", resetGaze);
  document.documentElement.addEventListener("pointerleave", resetGaze);
  let cancel;
  function load() {
    const show = () => (loaded.value = true);
    if (typeof window.requestIdleCallback === "function") {
      const id = requestIdleCallback(show, { timeout: 1200 });
      cancel = () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(show, 80);
      cancel = () => clearTimeout(id);
    }
  }
  if (!loaded.value) {
    if (document.readyState === "complete") load();
    else window.addEventListener("load", load, { once: true });
  }
  cleanup(() => {
    cancel?.();
    window.removeEventListener("load", load);
    window.removeEventListener("pointermove", look);
    window.removeEventListener("blur", resetGaze);
    document.documentElement.removeEventListener("pointerleave", resetGaze);
  });
});
onErrorCaptured(() => {
  failed.value = true;
  return false;
});
function updateMotion() {
  still.value = motion.matches;
  ready.value = false;
}
function updateVisibility() {
  foreground.value = !document.hidden;
}
onMounted(() => {
  if (!props.followCursor || navigator.connection?.saveData) return;
  observer = new IntersectionObserver(([entry]) => {
    visible.value = entry.isIntersecting;
  });
  observer.observe(button.value);
  motion.addEventListener("change", updateMotion);
  document.addEventListener("visibilitychange", updateVisibility);
});
onUnmounted(() => {
  observer?.disconnect();
  motion.removeEventListener("change", updateMotion);
  document.removeEventListener("visibilitychange", updateVisibility);
});
function resetGaze() {
  gaze.x = gaze.y = 0;
}
function look(e) {
  if (props.resting || e.pointerType === "touch") return;
  const rect = button.value.getBoundingClientRect();
  const dx = e.clientX - rect.left - rect.width / 2;
  const dy = e.clientY - rect.top - rect.height * 0.54;
  // Ease toward the maximum turn without losing direction at the screen edges.
  const distance = Math.hypot(dx, dy, rect.width * 1.5);
  gaze.x = dx / distance;
  gaze.y = dy / distance;
}
</script>
<template>
  <component
    :is="decorative ? 'div' : 'button'"
    ref="button"
    class="pip"
    :type="decorative ? undefined : 'button'"
    :aria-hidden="decorative || undefined"
    :aria-label="decorative ? undefined : label"
    @click="!decorative && $emit('click', $event)"
  >
    <span class="pip-model" aria-hidden="true">
      <PipScene
        v-if="loaded && !failed && !still"
        :active="active && !resting"
        :reaction="reaction"
        :jump-pose="jumpPose"
        :gaze="gaze"
        @ready="ready = true"
        @error="failed = true"
      />
      <img
        v-if="!ready || still || failed"
        src="/pip.webp"
        :fetchpriority="followCursor ? 'high' : 'auto'"
        alt=""
        width="100%"
        height="100%"
      />
    </span>
    <i /><i /><i />
  </component>
</template>
<style scoped>
.pip-model :deep(canvas) {
  pointer-events: none !important;
  touch-action: auto !important;
}
.pip-model img {
  position: absolute;
  inset: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .floating img,
  .chat-head img {
    animation: drift 4s ease-in-out infinite;
  }
}
@keyframes drift {
  50% {
    transform: translateY(-2px) rotate(2deg);
  }
}
</style>
