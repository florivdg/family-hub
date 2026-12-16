import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { createMeter, meterConfig, cost, usageApi, BudgetExceeded } from "./usage.ts";

const config = (budget: string) =>
  meterConfig({ PIP_MONTHLY_BUDGET_USD: budget, PIP_RESERVE_CHAT_USD: "0.1" });

test("cost includes cache reads and writes at their own rates", () => {
  const rates = { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 };
  expect(
    cost({ input: 1e4, output: 1e4, cacheWrite: 1e4, cacheRead: 1e4 }, rates),
  ).toBeCloseTo(0.0735, 6);
  const tokens = { input: 50000, output: 2000, cacheWrite: 25000, cacheRead: 25000 };
  const defaults = meterConfig({}).rates;
  expect(cost(tokens, defaults)).toBeCloseTo(0.009375, 7);
  expect(cost({ ...tokens, cacheRead: 25001 }, defaults)).toBeCloseTo(0.04687505, 8);
  expect(() => meterConfig({ PIP_MONTHLY_BUDGET_USD: "ten" })).toThrow();
});

test("parallel reservations cannot overshoot the budget", () => {
  const meter = createMeter(new Database(":memory:"), config("0.25"));
  const a = meter.begin("chat");
  meter.begin("chat");
  expect(() => meter.begin("chat")).toThrow(BudgetExceeded);
  expect(meter.report().pending).toBeCloseTo(0.2);
  a({ input: 1000, output: 100, cacheRead: 4000, cacheWrite: 0 });
  expect(meter.report()).toMatchObject({ calls: 1, pending: 0.1 });
  expect(meter.report().spent).toBeCloseTo(0.0002, 5);
  // Settled cost is lower than the hold, so a third call fits now.
  meter.begin("chat");
});

test("failed calls without usage keep their reservation as cost", () => {
  const meter = createMeter(new Database(":memory:"), config("1"));
  const finish = meter.begin("chat");
  finish();
  finish({ input: 1 });
  expect(meter.report().spent).toBeCloseTo(0.1);
});

test("usage survives restarts and is served by usageApi", async () => {
  const db = new Database(":memory:");
  createMeter(db, config("1")).begin("document")({
    input: 10,
    output: 20,
    cacheRead: 70,
  });
  const res = usageApi(db, config("1"))(new Request("http://kinly/api/usage"));
  const body = await res.json();
  expect(body).toMatchObject({
    estimate: true,
    currency: "USD",
    budget: 1,
    calls: 1,
    documentCalls: 1,
    tokens: { input: 10, output: 20, cacheRead: 70, cacheWrite: 0 },
    cacheHitRate: 0.875,
  });
  expect(
    usageApi(db)(new Request("http://kinly/api/usage", { method: "POST" })).status,
  ).toBe(405);
});
