import { computed, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";

export function useWorkspace() {
  const route = useRoute(),
    router = useRouter();
  const section = computed(() => route.meta.section ?? route.name);
  const panel = computed(() => route.params.id || route.query.pip === "offen");
  function closePanel(date) {
    const { pip, zeit, ...query } = route.query;
    if (typeof date === "string") query.datum = date;
    const target = router.resolve({
      path:
        section.value === "Kalender"
          ? "/kalender"
          : route.params.id
            ? "/aufgaben"
            : route.path,
      query,
    });
    if (history.state?.back === target.fullPath) router.back();
    else router.replace(target.fullPath);
  }
  function escape(e) {
    if (
      e.key === "Escape" &&
      panel.value &&
      !document.querySelector(":popover-open")
    )
      closePanel();
  }
  onMounted(() => document.addEventListener("keydown", escape));
  onUnmounted(() => document.removeEventListener("keydown", escape));

  return { section, panel, closePanel };
}
