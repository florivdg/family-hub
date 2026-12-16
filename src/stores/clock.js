import { computed, ref, onScopeDispose } from "vue";
import { dayKey, shift } from "@/utils/dates";

// An installed app can stay open across midnight or resume days later.
// Refresh the implicit date without navigating away from an explicit date or draft.
const now = ref(new Date());
export const today = computed(() => dayKey(now.value));
export const hour = computed(() => now.value.getHours());

export function useClock() {
  const sync = () => {
    now.value = new Date();
  };
  sync();
  const timer = setInterval(sync, 60000);
  document.addEventListener("visibilitychange", sync);
  onScopeDispose(() => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", sync);
  });
}
export function relativeDay(date) {
  if (date === today.value) return "Heute";
  if (date === shift(today.value, 1)) return "Morgen";
}
