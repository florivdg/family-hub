<script setup>
import { localCalendar as local } from "@/config";
import KinlyLogo from "@/components/layout/KinlyLogo.vue";
import { currentParent } from "@/stores/session";
import { logout } from "@/auth";
import { ref, computed } from "vue";
import {
  House,
  LogOut,
  CalendarDays,
  CircleCheckBig,
  Bell,
  ChevronDown,
  Users,
  Settings,
  Moon,
  Sun,
} from "@lucide/vue";

import { dark } from "@/stores/ui";
import { tasks, schedule } from "@/stores/items";
import { today } from "@/stores/clock";
import { detail } from "@/router/navigation";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import BasePopover from "@/components/ui/BasePopover.vue";
defineProps({ section: String });
const navigation = {
  Start: House,
  Kalender: CalendarDays,
  Aufgaben: CircleCheckBig,
};
const due = computed(() =>
  tasks().filter((t) => !t.done && t.due && t.due <= today.value),
);
const unread = ref(true);
const bell = computed(() =>
  unread.value && (due.value.length || schedule(today.value).length)
    ? "bell dot"
    : "bell",
);
</script>
<template>
  <header>
    <RouterLink class="brand" to="/"> <KinlyLogo />kinly </RouterLink>
    <nav aria-label="Hauptnavigation">
      <RouterLink
        v-for="(icon, name) in navigation"
        :key="name"
        :class="{ active: section === name }"
        :to="name === 'Aufgaben' ? { name, params: { id: '' } } : { name }"
      >
        <component :is="icon" />{{ name }}
      </RouterLink>
      <RouterLink class="pip-tab" to="/pip"
        ><img src="/pip.webp" width="27" height="27" alt="" />Pip</RouterLink
      >
    </nav>
    <div class="tools">
      <button
        class="circle"
        aria-label="Dunkelmodus"
        :aria-pressed="dark"
        :title="dark ? 'Hellen Modus aktivieren' : 'Dunkelmodus aktivieren'"
        @click="dark = !dark"
      >
        <Sun v-if="dark" /><Moon v-else />
      </button>
      <BasePopover label="Benachrichtigungen" :trigger="bell" @open="unread = false">
        <template #icon><Bell /></template>
        <strong>Heute</strong>
        <RouterLink v-for="i in schedule(today)" :key="i.id" :to="detail(i)"
          >{{ i.emoji }} {{ i.allDay ? "Ganztags" : i.time }} · {{ i.title }}</RouterLink
        >
        <span v-if="!schedule(today).length">Keine Termine heute</span>
        <RouterLink v-if="due.length" to="/aufgaben"
          ><CircleCheckBig /> Bis heute fällig · {{ due.length }}</RouterLink
        >
      </BasePopover>
      <BasePopover label="Familienmenü">
        <template #icon
          ><MemberAvatar :person="currentParent?.person ?? 0" /><ChevronDown :size="16"
        /></template>
        <RouterLink to="/familie"><Users /> Meine Familie</RouterLink>
        <RouterLink to="/einstellungen"><Settings /> Einstellungen</RouterLink>
        <button v-if="currentParent" @click="logout"><LogOut /> Abmelden</button>
      </BasePopover>
    </div>
  </header>
  <div v-if="local" class="local-note">
    Lokaler Testkalender · Keine Verbindung zu Google
  </div>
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
