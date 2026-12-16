<script setup>
import WeekSky from "@/components/calendar/WeekSky.vue";
import { dark } from "@/stores/ui";
import { ref, onMounted, onUnmounted } from "vue";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  X,
} from "@lucide/vue";
const offset = defineModel("offset");
const sound = defineModel("sound", { type: Boolean, required: true });
defineProps({ wall: Boolean, rangeLabel: String });
const canExpand = ref(document.fullscreenEnabled);
const expanded = ref(false);
function syncFullscreen() {
  expanded.value = !!document.fullscreenElement;
}
async function toggleFullscreen() {
  try {
    if (expanded.value) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    canExpand.value = false;
  }
}
onMounted(() => document.addEventListener("fullscreenchange", syncFullscreen));
onUnmounted(() => {
  document.removeEventListener("fullscreenchange", syncFullscreen);
  if (expanded.value) document.exitFullscreen();
});
</script>
<template>
  <div class="week-bar">
    <button
      class="sky"
      aria-label="Dunkelmodus"
      :aria-pressed="dark"
      :title="dark ? 'Hellen Modus aktivieren' : 'Dunkelmodus aktivieren'"
      @click="dark = !dark"
    >
      <WeekSky :night="dark" />
    </button>
    <div class="week-title">
      <h1>Unsere Woche</h1>
      <p aria-live="polite">
        {{ rangeLabel }}
      </p>
    </div>
    <div class="week-switch">
      <button
        :disabled="wall && offset <= -4"
        aria-label="Vorherige Woche"
        @click="offset--"
      >
        <ChevronLeft />
      </button>
      <button @click="offset = 0">Heute</button>
      <button
        :disabled="wall && offset >= 4"
        aria-label="Nächste Woche"
        @click="offset++"
      >
        <ChevronRight />
      </button>
    </div>
    <button
      class="tool"
      aria-label="Pips Töne"
      :aria-pressed="sound"
      :title="sound ? 'Pip stummschalten' : 'Pips Töne einschalten'"
      @click="sound = !sound"
    >
      <Volume2 v-if="sound" /><VolumeX v-else />
    </button>
    <button
      v-if="canExpand"
      class="tool"
      :aria-label="expanded ? 'Vollbild beenden' : 'Vollbild'"
      @click="toggleFullscreen"
    >
      <Minimize v-if="expanded" /><Maximize v-else />
    </button>
    <RouterLink v-if="!wall" class="tool" to="/kalender" aria-label="Zurück zum Kalender">
      <X />
    </RouterLink>
  </div>
</template>
<style scoped>
.week-bar,
.week-switch {
  display: flex;
  align-items: center;
}
.week-bar {
  margin: 0 0.4vw 4dvh;
  gap: 0.8vw;
}
.week-bar .sky {
  --size: clamp(48px, 8vmin, 100px);
  width: var(--size);
  height: var(--size);
  flex: none;
  margin-right: 0.4vw;
}
.kids-week .week-bar .sky svg {
  width: var(--size);
}
.week-title {
  margin-right: auto;
}
.kids-week h1 {
  font:
    850 clamp(28px, min(3.4vw, 4.8dvh), 64px)/1.1 "Nunito Variable",
    sans-serif;
  letter-spacing: -0.05em;
}
.week-title p {
  margin-top: 0.25em;
  color: var(--secondary);
  font-size: clamp(15px, 2.15dvh, 30px);
  font-weight: 550;
}
.week-switch {
  margin-right: 1.2vw;
  border-radius: 100px;
  background: var(--highlight);
  color: light-dark(#6440a2, #dfcfff);
  font-size: clamp(16px, 2.1vmin, 30px);
  font-weight: 750;
}
.week-bar :is(button, a) {
  height: clamp(44px, 5.7vmin, 76px);
  min-width: clamp(44px, 5.7vmin, 76px);
  border-radius: 100px;
}
.week-switch button:disabled {
  opacity: 0.35;
  cursor: default;
}
.week-switch button:nth-child(2) {
  padding: 0 0.65em;
}
.tool {
  color: var(--secondary);
  background: var(--surface);
  border: 1px solid light-dark(#ede9e6, var(--line));
}
.week-bar :is(button, a):hover {
  background: light-dark(#e3d7f9, #493967);
  color: light-dark(#7650bb, #f1e8ff);
}
.kids-week .week-bar svg {
  width: clamp(21px, 2.8vmin, 36px);
  height: auto;
}
@media (orientation: portrait), (max-width: 767px) {
  .week-bar {
    margin-bottom: 2.5dvh;
  }
  .week-title p {
    font-size: clamp(14px, 2vw, 24px);
  }
}
@media (max-width: 700px) {
  .week-bar {
    flex-wrap: wrap;
    row-gap: 1.5dvh;
  }
  .week-bar .sky {
    --size: 44px;
    margin-right: 1vw;
  }
  .kids-week h1 {
    font-size: clamp(18px, 5.4vw, 30px);
  }
  .week-title p {
    font-size: 13px;
  }
  .week-switch {
    order: 1;
    flex: 1 0 100%;
    justify-content: space-between;
  }
}
@media (max-width: 380px) {
  .week-switch {
    flex-basis: calc(100% - 52px);
  }
  .week-bar .tool[aria-pressed] {
    order: 2;
  }
}
</style>
