<script setup>
import { useClock } from "@/stores/clock";
import { computed } from "vue";
import SidePanel from "@/components/layout/SidePanel.vue";
import { happy } from "@/stores/ui";
import { useHousehold } from "@/composables/useHousehold";
import { serverMode } from "@/config";
import { useGoogleCalendar, calendarError } from "@/composables/useGoogleCalendar";
import { useWorkspace } from "@/composables/useWorkspace";
import AppHeader from "@/components/layout/AppHeader.vue";
import UnsavedChanges from "@/components/UnsavedChanges.vue";
import AppToast from "@/components/ui/AppToast.vue";
import PipMascot from "@/components/chat/PipMascot.vue";
useClock();
const { section, panel, closePanel } = useWorkspace();
const single = computed(() => !["Start", "Pip"].includes(section.value));

const shared = serverMode ? useHousehold() : null;
const retry = serverMode ? useGoogleCalendar() : null;
const loadingFamily = computed(() => shared && !shared.data.value);
const drafts = computed(() => shared?.drafts.value ?? []);
function dismiss() {
  if (shared) shared.drafts.value = [];
}
const loadingText = computed(() =>
  shared?.error.value
    ? "Deine Familie konnte nicht geladen werden."
    : "Familie wird geladen …",
);
const syncProblem = computed(() => {
  if (shared?.error.value) return { name: "Familie", reload: shared.refetch };
  if (calendarError.value && retry) return { name: "Kalender", reload: retry };
  return null;
});
</script>
<template>
  <button v-if="syncProblem" class="toast" @click="syncProblem.reload()">
    {{ syncProblem.name }} nicht aktuell · Erneut laden
  </button>
  <p v-if="loadingFamily" class="page" role="status">
    {{ loadingText }}
  </p>
  <RouterView v-else-if="$route.meta.standalone" />
  <template v-else>
    <AppHeader :section="section" />
    <div class="workspace" :class="{ split: panel }">
      <main :class="{ calendar: section === 'Kalender' }">
        <div v-if="single" class="heading page">
          <h1>{{ section }}</h1>
          <RouterLink v-if="section === 'Kalender'" class="pill kids-link" to="/kinder">
            <img src="/pip.webp" width="32" height="32" alt="" /> Kinderansicht
          </RouterLink>
        </div>
        <div :class="{ single }" :key="section" class="view">
          <RouterView />
        </div>
      </main>
      <SidePanel v-if="panel" @close="closePanel" />
      <PipMascot
        v-else-if="single"
        class="floating"
        :class="{ happy }"
        @click="$router.push({ query: { ...$route.query, pip: 'offen' } })"
      />
    </div>

    <UnsavedChanges v-if="drafts.length" :drafts="drafts" @dismiss="dismiss" />
    <AppToast />
  </template>
</template>
