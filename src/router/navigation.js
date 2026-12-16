export const sectionFor = (route) => route.meta.section ?? route.name;
export function detail(item) {
  return item.day
    ? { path: `/kalender/termin/${item.id}`, query: { datum: item.day } }
    : `/aufgaben/${item.id}`;
}
export function openChat(router) {
  const navigate = () => router.push("/pip");
  if (
    document.startViewTransition &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    document.startViewTransition(navigate);
  } else navigate();
}
