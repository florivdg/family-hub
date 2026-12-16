import { ref, onScopeDispose } from "vue";

// Keep the hidden desktop time grid out of the phone's tab order and DOM.
export function usePhone() {
  const media = matchMedia("(max-width: 760px)");
  const phone = ref(media.matches);
  const sync = () => (phone.value = media.matches);
  media.addEventListener?.("change", sync);
  onScopeDispose(() => media.removeEventListener?.("change", sync));
  return phone;
}
