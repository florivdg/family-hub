<script setup>
import { currentParent, logout } from "@/stores/session";
import { ref } from "vue";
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
import { schedule } from "@/stores/items";
import { today } from "@/utils/dates";
import { detail } from "@/router/navigation";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import BasePopover from "@/components/ui/BasePopover.vue";
defineProps({ section: String });
const navigation = {
  Start: House,
  Kalender: CalendarDays,
  Aufgaben: CircleCheckBig,
};
const unread = ref(true);
</script>
<template>
  <header>
    <RouterLink class="brand" to="/">
      <svg viewBox="0 0 40 40" width="38">
        <g fill="#b89bff">
          <ellipse
            v-for="i in 7"
            :key="i"
            cx="20"
            cy="12"
            rx="8"
            ry="11"
            :transform="`rotate(${(i * 360) / 7} 20 20)`"
          />
        </g>
        <path
          d="M14 17v2m12-2v2m-10 5q4 5 8 0"
          fill="none"
          stroke="#2a1944"
          stroke-width="2.6"
          stroke-linecap="round"
        /></svg
      >kinly
    </RouterLink>
    <nav>
      <RouterLink
        v-for="(icon, name) in navigation"
        :key="name"
        :class="{ active: section === name }"
        :to="name === 'Aufgaben' ? { name, params: { id: '' } } : { name }"
      >
        <component :is="icon" />{{ name }}
      </RouterLink>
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
      <BasePopover
        label="Benachrichtigungen"
        :trigger="unread ? 'bell dot' : 'bell'"
        @open="unread = false"
      >
        <template #icon><Bell /></template>
        <strong>Heute</strong>
        <RouterLink v-for="i in schedule(today)" :key="i.id" :to="detail(i)"
          >{{ i.emoji }} {{ i.allDay ? "Ganztags" : i.time }} ·
          {{ i.title }}</RouterLink
        >
        <span v-if="!schedule(today).length">Keine Termine heute</span>
      </BasePopover>
      <BasePopover label="Familienmenü">
        <template #icon
          ><MemberAvatar :person="currentParent?.person ?? 0" /><ChevronDown
            :size="16"
        /></template>
        <RouterLink to="/familie"><Users /> Meine Familie</RouterLink>
        <RouterLink to="/einstellungen"><Settings /> Einstellungen</RouterLink>
        <button v-if="currentParent" @click="logout">
          <LogOut /> Abmelden
        </button>
      </BasePopover>
    </div>
  </header>
</template>
