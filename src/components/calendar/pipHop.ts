import { planHops } from "./pipPhysics";

function destination(origin: DOMRect, icon: DOMRect, sideLabel: boolean) {
  // In the tablet's row layout the title starts just to the right of the icon.
  const size = Math.min(origin.width * 0.84, icon.width * 0.91);
  const x = sideLabel ? icon.left + size * 0.4 : icon.right + size * 0.12;
  return {
    x: Math.min(innerWidth - size / 2 - 4, x) - origin.left - origin.width / 2,
    y: icon.top + size * (sideLabel ? -0.07 : 0.16) - origin.top - origin.height / 2,
    scale: size / origin.width,
  };
}

function landing(element: HTMLElement, origin: DOMRect) {
  const activity = element.closest(".days")?.querySelector(".up-next");
  if (!activity) return;
  const icon = activity.querySelector(".picture")!.getBoundingClientRect();
  if (icon.top >= 40 && icon.bottom <= innerHeight)
    return destination(origin, icon, getComputedStyle(activity).display === "grid");
}

export function hop(element: HTMLElement, guide: boolean) {
  const origin = element.getBoundingClientRect();
  const perch = guide ? landing(element, origin) : undefined;
  const plan = planHops(origin.width, origin.top - 4, perch);
  const steps = Math.ceil(90 * plan.duration);
  const frames = Array.from({ length: steps + 1 }, (_, step) => {
    const { x, y, scale } = plan.sample((plan.duration * step) / steps);
    return { transform: `translate(${x}px, ${y}px) scale(${scale})` };
  });
  const duration = plan.duration * 1000;
  const animation = element.animate(frames, duration);
  return {
    animation,
    duration,
    pose: () => plan.sample(Number(animation.currentTime) / 1000),
  };
}
