<script setup>
import { CalendarCheck, ArrowRight } from "@lucide/vue";
defineProps({
  proposal: { type: Object, required: true },
  day: String,
  deciding: Boolean,
});
defineEmits(["decide"]);
const states = {
  pending: "Wartet auf eure Bestätigung",
  applying: "Wird übernommen …",
  confirmed: "Übernommen",
  cancelled: "Verworfen",
  failed: "Status unklar. Bitte vor einem neuen Versuch prüfen.",
};
</script>
<template>
  <div
    class="proposal"
    :class="proposal.state"
    role="group"
    :aria-label="'Vorschlag: ' + proposal.summary"
  >
    <CalendarCheck aria-hidden="true" />
    <div>
      <strong>{{ proposal.summary }}</strong>
      <small>{{ states[proposal.state] }}</small>
    </div>
    <div v-if="proposal.state === 'pending'" class="proposal-actions">
      <button type="button" :disabled="deciding" @click="$emit('decide', false)">
        Verwerfen
      </button>
      <button
        type="button"
        class="primary"
        :disabled="deciding"
        @click="$emit('decide', true)"
      >
        Übernehmen
      </button>
    </div>
    <RouterLink
      v-else-if="proposal.state === 'confirmed'"
      :to="
        proposal.resource === 'tasks'
          ? '/aufgaben'
          : { path: '/kalender', query: { datum: proposal.day ?? day } }
      "
      class="more"
      >{{ proposal.resource === "tasks" ? "Zu den Aufgaben" : "Zum Kalender" }}
      <ArrowRight aria-hidden="true"
    /></RouterLink>
  </div>
</template>
