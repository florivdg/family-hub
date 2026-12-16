import { expect, test } from "bun:test";
import { planHops } from "@/components/calendar/pipPhysics";

test("Pip loads the legs, accelerates under gravity, then absorbs and rebounds", () => {
  const jump = planHops(80, 120);
  expect(jump.sample(0.08).stretch).toBeLessThan(-0.1);
  const y = (t) => jump.sample(t).y;
  const acceleration = (t) => (y(t + 0.04) - 2 * y(t) + y(t - 0.04)) / 0.04 ** 2;
  expect(acceleration(0.25)).toBeCloseTo(1920);
  expect(acceleration(0.49)).toBeCloseTo(acceleration(0.25));
  expect(y(0.36)).toBeLessThan(-40);
  expect(jump.sample(0.62).stretch).toBeLessThan(-0.1);
  expect(y(0.72)).toBeLessThan(0);
  expect(y(0.72)).toBeGreaterThan(-4);
  expect(Math.abs(jump.sample(0.64).leaves)).toBeGreaterThan(0.1);
  expect(Math.abs(jump.sample(jump.duration).leaves)).toBeLessThan(0.05);
});

test("jumps stay within headroom, reach the perch and return to the date", () => {
  for (const [x, y] of [
    [250, 140],
    [-33, 660],
    [80, -15],
    [0, 0],
  ]) {
    const plan = planHops(64, 24, { x, y, scale: 0.7 });
    const samples = Array.from({ length: 241 }, (_, i) =>
      plan.sample((i * plan.duration) / 240),
    );
    expect(Math.min(...samples.map((s) => s.y))).toBeGreaterThanOrEqual(-24);
    expect(
      samples.some((s) => s.x === x && Math.abs(s.y - y) < 0.001 && s.scale === 0.7),
    ).toBe(true);
    expect(samples.at(-1)).toMatchObject({ x: 0, scale: 1 });
    expect(samples.at(-1).y).toBeCloseTo(0);
    expect(samples.every((s) => Object.values(s).every(Number.isFinite))).toBe(true);
  }
  expect(planHops(44, 0).sample(0.16).y).toBe(0);
});
