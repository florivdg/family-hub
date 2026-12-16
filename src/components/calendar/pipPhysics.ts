type Point = { x: number; y: number; scale: number };

const home = { x: 0, y: 0, scale: 1 };
const windup = 0.16;
const contact = 0.095;

// Screen coordinates increase downwards. Solve both sides of the apex so
// even a jump down to the last row starts with a real upward push.
function jump(from: Point, to: Point, apex: number, gravity: number, size: number) {
  const rise = Math.sqrt((2 * (from.y - apex)) / gravity);
  const fall = Math.sqrt((2 * (to.y - apex)) / gravity);
  const flight = rise + fall;
  const impact = gravity * fall;
  const speed = impact / Math.sqrt(gravity * size);
  // Retain a quarter of the vertical speed. Cap the bounce on long drops.
  const rebound = Math.min(impact * 0.26, Math.sqrt(0.42 * gravity * size));
  const bounceTime = (2 * rebound) / gravity;
  const direction = Math.tanh((to.x - from.x) / size);
  const load = Math.min(1, speed / 2);
  const touchdown = windup + flight;

  function airborne(t: number) {
    const fraction = t / flight;
    const lift = Math.sin(Math.PI * fraction);
    const velocity = gravity * (t - rise);
    return {
      x: from.x + (to.x - from.x) * fraction,
      y: apex + (gravity * (t - rise) ** 2) / 2,
      scale: from.scale + (to.scale - from.scale) * fraction,
      lean: direction * lift * 0.24,
      stretch: Math.min(0.05, Math.abs(velocity) / 7000) * lift,
      lift,
    };
  }

  function grounded(time: number) {
    const t = time - touchdown;
    if (t < 0) {
      const crouch = Math.sin((Math.PI * time) / windup) ** 2;
      return { ...from, lean: -0.1 * crouch, stretch: -0.16 * crouch, lift: 0 };
    }
    const b = Math.min(bounceTime, Math.max(0, t - contact));
    const height = b * (rebound - (gravity * b) / 2);
    // Absorb the impact, then settle after a much smaller second landing.
    const impactPulse = Math.sin(Math.PI * Math.min(1, t / contact));
    const settle = Math.max(0, t - contact - bounceTime);
    const spring = Math.exp(-17 * settle) * Math.sin(36 * settle);
    return {
      ...to,
      y: to.y - height,
      lean: direction * load * (0.13 * impactPulse - 0.1 * spring),
      stretch: -(0.1 + 0.1 * load) * impactPulse - 0.08 * load * spring,
      lift: height / size,
    };
  }

  return {
    duration: touchdown + contact + bounceTime + 0.24,
    sample(time: number) {
      const t = time - windup;
      const pose = t >= 0 && t < flight ? airborne(t) : grounded(time);
      // A damped angular response lets the sprout lag behind each impulse.
      const leaves = 0.28 * ring(t) - (0.28 + 0.36 * load) * ring(time - touchdown);
      return { ...pose, leaves };
    },
  };
}

function ring(t: number) {
  return t > 0 ? Math.exp(-7 * t) * Math.sin(25 * t) : 0;
}

export function planHops(size: number, headroom: number, perch?: Point) {
  const room = Math.max(0, headroom);
  const gravity = Math.max(size * 24, 2.9 * Math.abs(perch?.y ?? 0));
  const wave = jump(home, home, -Math.min(room, size * 0.52), gravity, size);
  if (!perch || room === 0 || perch.y < -room) return wave;
  const clearance = Math.min(size, size * 0.55 + Math.abs(perch.x) * 0.12);
  const apex = Math.max(-room, Math.min(0, perch.y) - clearance);
  const out = jump(home, perch, apex, gravity, size);
  const back = jump(perch, home, apex, gravity, size);
  const leave = wave.duration;
  const returnAt = leave + out.duration + 0.54;
  return {
    duration: returnAt + back.duration,
    sample(time: number) {
      if (time < leave) return wave.sample(time);
      if (time < returnAt) return out.sample(time - leave);
      return back.sample(time - returnAt);
    },
  };
}
