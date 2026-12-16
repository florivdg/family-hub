import { sectionFor } from "./navigation";
import { createRouter, createWebHistory } from "vue-router";
import HomeView from "@/views/HomeView.vue";
import ItemChecklist from "@/components/items/ItemChecklist.vue";
import PipChat from "@/components/chat/PipChat.vue";
const CalendarView = () => import("@/views/CalendarView.vue");
const router = createRouter({
  history: createWebHistory(),
  linkExactActiveClass: "active",
  routes: [
    { path: "/", name: "Start", component: HomeView },
    {
      path: "/kinder",
      name: "Kinderkalender",
      component: () => import("@/views/KidsWeekView.vue"),
      meta: { standalone: true },
    },
    { path: "/kalender", name: "Kalender", component: CalendarView },
    {
      path: "/kalender/termin/:id",
      name: "Termin",
      component: CalendarView,
      meta: { section: "Kalender" },
    },
    { path: "/aufgaben/:id?", name: "Aufgaben", component: ItemChecklist },
    { path: "/pip", name: "Pip", component: PipChat },
    {
      path: "/familie",
      name: "Familie",
      component: () => import("@/views/FamilyView.vue"),
    },
    {
      path: "/einstellungen",
      name: "Einstellungen",
      component: () => import("@/views/SettingsView.vue"),
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
  scrollBehavior(to, from, saved) {
    return saved ?? (sectionFor(to) !== sectionFor(from) ? { top: 0 } : false);
  },
});
router.afterEach((to, from, failure) => {
  if (failure) return;
  document.querySelectorAll(":popover-open").forEach((el) => {
    if (el instanceof HTMLElement) el.hidePopover();
  });
  document.title = `Kinly · ${String(to.name)}`;
});
export default router;
