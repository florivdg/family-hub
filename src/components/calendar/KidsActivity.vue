<script setup lang="ts">
import { Star, UsersRound } from "@lucide/vue";
import { personColor } from "@/utils/calendarDisplay";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
import type { CalendarEvent } from "@/composables/useCalendar";
import type { ActivityState } from "@/utils/weekGuide";
defineProps<{ event: CalendarEvent; wall?: boolean; state: ActivityState }>();
const labels = {
  past: "Vorbei",
  ongoing: "Jetzt",
  "up-next": "Als Nächstes",
  future: "",
  "all-day": "",
};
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
  <div
    class="activity"
    :class="state"
    :aria-current="state === 'ongoing' ? 'time' : undefined"
    :title="event.title"
  >
    <span class="symbol" aria-hidden="true">
      <img
        v-if="pictures[event.emoji]"
        class="picture"
        :src="`/week/${pictures[event.emoji]}.webp`"
        alt=""
      />
      <span v-else class="picture" aria-hidden="true">{{ event.emoji || "📅" }}</span>
      <Star v-if="state === 'up-next'" class="next-star" />
      <span v-else-if="state === 'ongoing'" class="now-dot" />
    </span>
    <strong
      ><span v-if="labels[state]" class="sr-only">{{ labels[state] }}: </span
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
