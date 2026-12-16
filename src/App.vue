<script setup>
import { ArrowLeft, X } from "@lucide/vue";
import { happy } from "@/stores/ui";
import { useHousehold } from "@/composables/useHousehold";
import { serverMode } from "@/stores/items";
import {
  useGoogleCalendar,
  calendarError,
} from "@/composables/useGoogleCalendar";
import { useWorkspace } from "@/composables/useWorkspace";
import AppHeader from "@/components/layout/AppHeader.vue";
import AppToast from "@/components/ui/AppToast.vue";
import ItemDetails from "@/components/items/ItemDetails.vue";
import PipChat from "@/components/chat/PipChat.vue";
import PipMascot from "@/components/chat/PipMascot.vue";
const { section, panel, closePanel } = useWorkspace();
const local = document.documentElement.dataset.calendar === "local";
const shared = serverMode ? useHousehold() : null;
const retry = serverMode ? useGoogleCalendar() : null;
</script>
<template>
  <button v-if="shared?.error.value" class="toast" @click="shared.refetch()">
    Familie nicht aktuell · Erneut laden
  </button>
  <button v-else-if="calendarError" class="toast" @click="retry()">
    Kalender nicht aktuell · Erneut laden
  </button>
  <p v-if="shared && !shared.data.value" class="page" role="status">
    Familie wird geladen …
  </p>
  <RouterView v-else-if="$route.meta.standalone" />
  <template v-else>
    <AppHeader :section="section" />
    <div v-if="local" class="local-note">
      Lokaler Testkalender · Keine Verbindung zu Google
    </div>
    <div class="workspace" :class="{ split: panel }">
      <main :class="{ calendar: section === 'Kalender' }">
        <div v-if="!['Start', 'Pip'].includes(section)" class="heading page">
          <h1>{{ section }}</h1>
          <RouterLink
            v-if="section === 'Kalender'"
            class="pill kids-link"
            to="/kinder"
          >
            <img src="/pip.webp" width="32" height="32" alt="" /> Kinderansicht
          </RouterLink>
        </div>
        <div
          :class="{ single: !['Start', 'Pip'].includes(section) }"
          :key="section"
          class="view"
        >
          <RouterView />
        </div>
      </main>
      <aside
        v-if="panel"
        class="drawer"
        :aria-label="$route.params.id ? 'Details' : 'Chat mit Pip'"
      >
        <div class="heading">
          <button class="circle" aria-label="Schließen" @click="closePanel">
            <ArrowLeft class="mobile" /><X class="desktop" />
          </button>
        </div>
        <ItemDetails
          v-if="$route.params.id"
          :key="$route.path"
          @close="closePanel"
        />
        <PipChat v-else compact />
      </aside>
      <PipMascot
        v-else-if="!['Start', 'Pip'].includes(section)"
        class="floating"
        :class="{ happy }"
        @click="$router.push({ query: { ...$route.query, pip: 'offen' } })"
      />
    </div>

    <AppToast />
  </template>
</template>

<style scoped>
.local-note {
  text-align: center;
  font-size: 12px;
  color: var(--muted);
  padding: 4px;
  background: var(--soft);
}
</style>
