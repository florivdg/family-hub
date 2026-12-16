type Point = { x: number; y: number; scale: number };

const home = { x: 0, y: 0, scale: 1 };

function pose({ x, y, scale }: Point, offset: number, tilt = 0, squash = 1) {
  return {
    offset,
    transform: `translate(${x}px, ${y}px) rotate(${tilt}deg) scale(${scale / squash}, ${scale * squash})`,
  };
}

// Sample a short parabolic jump, with a little compression on landing.
function arc(from: Point, to: Point, start: number, end: number, height: number) {
  const frames: ReturnType<typeof pose>[] = [];
  for (let step = 1; step <= 16; step++) {
    const t = step / 16;
    const point = {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t - 4 * height * t * (1 - t),
      scale: from.scale + (to.scale - from.scale) * t,
    };
    const tilt = 12 * Math.sin(t * Math.PI) * Math.sign(to.x - from.x);
    frames.push(pose(point, start + t * (end - start), tilt));
  }
  return frames;
}

function destination(origin: DOMRect, icon: DOMRect, sideLabel: boolean): Point {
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
  const height = Math.max(0, Math.min(origin.top - 4, origin.width * 0.46));
  const wave = [
    pose(home, 0),
    pose(home, 0.055, -6, 0.87),
    ...arc(home, home, 0.055, 0.18, height),
    pose(home, 0.21, 6, 0.93),
    pose(home, 0.25),
  ];
  if (!perch) {
    return element.animate(
      wave.map((frame) => ({ ...frame, offset: frame.offset * 4 })),
      950,
    );
  }
  return element.animate(
    [
      ...wave,
      ...arc(home, perch, 0.25, 0.44, height),
      pose(perch, 0.47, 5, 0.9),
      pose(perch, 0.5, -8),
      pose(perch, 0.67, -8),
      pose(perch, 0.7, -4, 0.9),
      ...arc(perch, home, 0.7, 0.93, height),
      pose(home, 0.96, -5, 0.9),
      pose(home, 1),
    ],
    3700,
  );
}
