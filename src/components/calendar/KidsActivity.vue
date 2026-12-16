<script setup lang="ts">
import { Star, UsersRound } from "@lucide/vue";
import { personColor } from "@/utils/calendarDisplay";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import type { CalendarEvent } from "@/composables/useCalendar";
defineProps<{ event: CalendarEvent; wall?: boolean; upNext?: boolean }>();
const pictures: Record<string, string> = {
  "🎒": "backpack",
  "⚽": "soccer_ball",
  "🍝": "spaghetti",
  "🎹": "musical_keyboard",
  "🚗": "automobile",
  "🎂": "birthday_cake",
  "📅": "calendar",
  "🎨": "artist_palette",
  "🧸": "teddy_bear",
  "🤿": "diving_mask",
  "📚": "books",
  "🍕": "pizza",
  "🛝": "playground_slide",
  "🍿": "popcorn",
  "🐴": "horse_face",
  "🚲": "bicycle",
  "🦒": "giraffe",
  "🥞": "pancakes",
  "🪁": "kite",
  "🍦": "soft_ice_cream",
};
const shortTitles: Record<string, string> = {
  "Kinder zur Schule bringen": "Schule",
  Fußballtraining: "Fußball",
  Familienessen: "Abendessen",
  Klavierunterricht: "Klavier",
};
</script>
<template>
  <div class="activity" :class="{ 'up-next': upNext }" :title="event.title">
    <span class="symbol" aria-hidden="true">
      <img
        v-if="pictures[event.emoji]"
        class="picture"
        :src="`/week/${pictures[event.emoji]}.webp`"
        alt=""
      />
      <span v-else class="picture" aria-hidden="true">{{ event.emoji || "📅" }}</span>
      <Star v-if="upNext" class="next-star" />
    </span>
    <strong
      ><span v-if="upNext" class="sr-only">Als Nächstes: </span
      >{{ shortTitles[event.title] ?? event.title }}</strong
    >
    <div class="who">
      <time :datetime="event.allDay ? event.day : event.time">{{
        event.allDay ? "Ganztags" : event.time
      }}</time>
      <UsersRound v-if="event.person === -1" role="img" aria-label="Alle" />
      <span v-else-if="wall" class="avatars"
        ><b :style="{ background: personColor(event.person) }">{{
          event.initial
        }}</b></span
      >
      <MemberAvatar v-else :person="event.person" />
    </div>
  </div>
</template>
