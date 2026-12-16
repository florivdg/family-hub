<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import PipMascot from "@/components/chat/PipMascot.vue";
import { hop } from "./pipHop";

const props = defineProps<{ weekday: string; nextLabel?: string }>();
const emit = defineEmits<{ tap: [] }>();
const anchor = ref<HTMLElement>();
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const reaction = ref(0);
const playing = ref(false);
const resting = ref(false);
const announcement = ref("");
const trip = shallowRef<ReturnType<typeof hop>>();
let idle: number | undefined;
let end: number | undefined;
let visible = false;
let observer: IntersectionObserver | undefined;
let visit = true;

function still() {
  return motion.matches || navigator.connection?.saveData;
}

function schedule() {
  clearTimeout(idle);
  if (!visible || document.hidden || still()) return;
  idle = window.setTimeout(
    () => {
      play(visit);
      visit = !visit;
    },
    45000 + Math.random() * 35000,
  );
}

function stop() {
  clearTimeout(end);
  trip.value?.animation.cancel();
  trip.value = undefined;
  resting.value = true;
  playing.value = false;
  announcement.value = "";
}

function restAfterJump() {
  clearTimeout(end);
  const flight = trip.value;
  const remaining = flight ? flight.duration - Number(flight.animation.currentTime) : 0;
  end = window.setTimeout(stop, Math.max(1800, remaining) + 60);
  schedule();
}

function play(guide: boolean) {
  const element = anchor.value;
  if (!element || document.hidden) return;
  stop();
  playing.value = true;
  resting.value = false;
  reaction.value++;
  if (!still()) trip.value = hop(element, guide);
  restAfterJump();
}

function tap() {
  emit("tap");
  // A second tap in mid-air gets a fresh smile without teleporting Pip home.
  if (trip.value?.animation.playState === "running") {
    reaction.value++;
    restAfterJump();
  } else play(true);
  announcement.value =
    "Heute ist " +
    props.weekday +
    "." +
    (props.nextLabel ? " Als Nächstes: " + props.nextLabel : "");
}

function reset() {
  stop();
  schedule();
}
watch(() => props.nextLabel, reset);
onMounted(() => {
  end = window.setTimeout(stop, 5500);
  observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) stop();
    schedule();
  });
  observer.observe(anchor.value!);
  motion.addEventListener("change", reset);
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("resize", reset);
});
onUnmounted(() => {
  stop();
  clearTimeout(idle);
  observer?.disconnect();
  motion.removeEventListener("change", reset);
  document.removeEventListener("visibilitychange", reset);
  window.removeEventListener("resize", reset);
});
</script>

<template>
  <span class="guide" ref="anchor" :class="{ visiting: playing }">
    <PipMascot
      follow-cursor
      :label="nextLabel ? 'Pip zeigt heute und den nächsten Termin' : 'Pip zeigt heute'"
      :reaction="reaction"
      :jump-pose="trip?.pose"
      :resting="resting"
      @click="tap"
    />
    <span class="sr-only" role="status">{{ announcement }}</span>
  </span>
</template>

<style scoped>
.guide {
  position: absolute;
  z-index: 1;
  width: var(--pip-size);
  aspect-ratio: 1;
  right: 0;
  top: 50%;
  translate: 0 -50%;
}
.guide .pip {
  width: 100%;
  margin: 0;
  border-radius: 50%;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.guide :deep(i) {
  display: none;
}
.guide :deep(i:nth-last-child(2)) {
  display: block;
  width: 16%;
  height: 19%;
  top: 14%;
  left: 80%;
  background: #ffe487;
}
.guide.visiting {
  z-index: 3;
}
</style>
