<script setup>
import { ChevronLeft, ChevronRight, ArrowRight } from "@lucide/vue";
import { dateLabel, clock } from "@/utils/calendarDisplay";
import { eventIcons } from "@/utils/calendarDisplay";
import { useCalendar } from "@/composables/useCalendar";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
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
      <RouterLink
        v-for="i in events(day).slice(0, 3)"
        :key="i.id"
        class="row event"
        :to="link(i.id, day)"
      >
        <span class="emoji" :class="'color' + eventIcons.indexOf(i.emoji)">{{
          i.emoji
        }}</span>
        <span class="label"
          >{{ i.title
          }}<small>{{ i.allDay ? "Ganztags" : clock(i.time) }}</small></span
        ><MemberAvatar :person="i.person" />
      </RouterLink>
      <button v-if="!events(day).length" class="empty" @click="create(day)">
        Noch nichts geplant. Termin hinzufügen
      </button>
    </div>
    <RouterLink class="more" :to="{ name: 'Kalender', query: queryFor(day) }"
      >Zum Kalender <ArrowRight
    /></RouterLink>
  </article>
</template>
