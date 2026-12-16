<script setup>
import { ChevronLeft, ChevronRight, ArrowRight } from "@lucide/vue";
import { dateLabel } from "@/utils/calendarDisplay";
import AgendaEvent from "./AgendaEvent.vue";
import { useCalendar } from "@/composables/useCalendar";

const { day, heading, move, queryFor, events, link, create } = useCalendar();
</script>
<template>
  <article>
    <div class="heading">
      <h2>{{ heading }}</h2>
      <span class="date">{{ dateLabel(day) }}</span>
      <div class="controls">
        <button aria-label="Vorheriger Tag" @click="move(-1)">
          <ChevronLeft />
        </button>
        <button aria-label="Nächster Tag" @click="move(1)">
          <ChevronRight />
        </button>
      </div>
    </div>
    <div class="rows">
      <AgendaEvent
        v-for="i in events(day).slice(0, 3)"
        :key="i.id"
        :event="i"
        :to="link(i.id, day)"
      />
      <button v-if="!events(day).length" class="empty" @click="create(day)">
        Noch nichts geplant. Termin hinzufügen
      </button>
    </div>
    <RouterLink class="more" :to="{ name: 'Kalender', query: queryFor(day) }"
      >Zum Kalender <ArrowRight
    /></RouterLink>
  </article>
</template>
