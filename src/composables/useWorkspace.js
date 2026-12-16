import { sectionFor } from "@/router/navigation";
import { computed, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";

export function useWorkspace() {
  const route = useRoute(),
    router = useRouter();
  const section = computed(() => sectionFor(route));
  const panel = computed(() => route.params.id || route.query.pip === "offen");
  const basePath = computed(() => {
    if (section.value === "Kalender") return "/kalender";
    return route.params.id ? "/aufgaben" : route.path;
  });
  function closePanel(date) {
    const query = { ...route.query };
    delete query.pip;
    delete query.zeit;
    if (typeof date === "string") query.datum = date;
    const target = router.resolve({
      path: basePath.value,
      query,
    });
    if (history.state?.back === target.fullPath) router.back();
    else void router.replace(target.fullPath);
  }
  function escape(e) {
    if (e.key === "Escape" && panel.value && !document.querySelector(":popover-open"))
      closePanel();
  }
  onMounted(() => document.addEventListener("keydown", escape));
  onUnmounted(() => document.removeEventListener("keydown", escape));

  return { section, panel, closePanel };
}
