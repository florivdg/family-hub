import { Database } from "bun:sqlite";
import { Temporal } from "@js-temporal/polyfill";

// Estimated USD per million tokens. Haiku 5.5, standard global pricing and 5m cache.
type Rates = {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
};
export type Tokens = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};
type Kind = "chat" | "document";
type MeterConfig = {
  budget: number;
  rates: Rates;
  reserve: Record<Kind, number>;
  staleMs: number;
};

export class BudgetExceeded extends Error {
  constructor() {
    super("Monthly Pip budget exhausted");
  }
}

function num(value: string | undefined, fallback: number) {
  const n = Number(value);
  return value === undefined || !value.trim() ? fallback : validAmount(n);
}

function validAmount(n: number) {
  if (!Number.isFinite(n) || n < 0) throw new Error("Invalid Pip budget or rate");
  return n;
}
export function meterConfig(
  env: Record<string, string | undefined> = process.env,
): MeterConfig {
  return {
    budget: num(env.PIP_MONTHLY_BUDGET_USD, 10),
    rates: {
      input: num(env.PIP_RATE_INPUT_USD, 0.1),
      output: num(env.PIP_RATE_OUTPUT_USD, 0.5),
      cacheWrite: num(env.PIP_RATE_CACHE_WRITE_USD, 0.125),
      cacheRead: num(env.PIP_RATE_CACHE_READ_USD, 0.01),
    },
    // Held while a call runs, so parallel calls cannot overshoot together.
    reserve: {
      chat: num(env.PIP_RESERVE_CHAT_USD, 0.05),
      document: num(env.PIP_RESERVE_DOCUMENT_USD, 0.25),
    },
    staleMs: 15 * 60_000,
  };
}

export function cost(tokens: Tokens, rates: Rates) {
  const multiplier =
    tokens.input + tokens.cacheRead + tokens.cacheWrite > 100_000 ? 5 : 1;
  return (
    multiplier *
    ((tokens.input * rates.input +
      tokens.output * rates.output +
      tokens.cacheWrite * rates.cacheWrite +
      tokens.cacheRead * rates.cacheRead) /
      1_000_000)
  );
}

function month(now = Temporal.Now.instant()) {
  return now.toZonedDateTimeISO("Europe/Berlin").toPlainDate().toString().slice(0, 7);
}

function migrate(db: Database) {
  db.run(`CREATE TABLE IF NOT EXISTS pip_usage (
    id INTEGER PRIMARY KEY,
    month TEXT NOT NULL,
    at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    settled INTEGER NOT NULL DEFAULT 0,
    reserved REAL NOT NULL,
    cost REAL NOT NULL DEFAULT 0,
    input INTEGER NOT NULL DEFAULT 0,
    output INTEGER NOT NULL DEFAULT 0,
    cache_read INTEGER NOT NULL DEFAULT 0,
    cache_write INTEGER NOT NULL DEFAULT 0
  )`);
  db.run("CREATE INDEX IF NOT EXISTS pip_usage_month ON pip_usage (month)");
}

type Row = {
  calls: number;
  documents: number;
  spent: number;
  pending: number;
  input: number;
  output: number;
  cache_read: number;
  cache_write: number;
};

function monthlyReport(m: string, t: Row, config: MeterConfig) {
  const prompt = t.input + t.cache_read + t.cache_write;
  const round = (n: number) => Math.round(n * 10_000) / 10_000;
  return {
    month: m,
    currency: "USD",
    estimate: true,
    budget: config.budget,
    spent: round(t.spent),
    pending: round(t.pending),
    remaining: round(Math.max(0, config.budget - t.spent - t.pending)),
    exhausted:
      config.budget === 0 || t.spent + t.pending + config.reserve.chat > config.budget,
    calls: t.calls,
    documentCalls: t.documents,
    tokens: {
      input: t.input,
      output: t.output,
      cacheRead: t.cache_read,
      cacheWrite: t.cache_write,
    },
    cacheHitRate: prompt ? round(t.cache_read / prompt) : 0,
    rates: config.rates,
  };
}
export type Meter = ReturnType<typeof createMeter>;

export function createMeter(
  db: Database = new Database(":memory:"),
  config = meterConfig(),
) {
  migrate(db);
  const totals = db.query<Row, [number, string]>(`SELECT
      COUNT(*) FILTER (WHERE settled = 1) AS calls,
      COUNT(*) FILTER (WHERE settled = 1 AND kind = 'document') AS documents,
      COALESCE(SUM(cost) FILTER (WHERE settled = 1), 0) AS spent,
      COALESCE(SUM(reserved) FILTER (WHERE settled = 0 AND at > ?), 0) AS pending,
      COALESCE(SUM(input), 0) AS input,
      COALESCE(SUM(output), 0) AS output,
      COALESCE(SUM(cache_read), 0) AS cache_read,
      COALESCE(SUM(cache_write), 0) AS cache_write
    FROM pip_usage WHERE month = ?`);
  const insert = db.query(
    "INSERT INTO pip_usage (month, at, kind, reserved) VALUES (?, ?, ?, ?) RETURNING id",
  );
  const settle = db.query(`UPDATE pip_usage SET settled = 1, cost = ?, input = ?,
    output = ?, cache_read = ?, cache_write = ? WHERE id = ? AND settled = 0`);
  const read = (m = month()) => totals.get(Date.now() - config.staleMs, m)!;

  // Check and reservation run in one write transaction, so concurrent
  // requests and other processes on the same file see each other's holds.
  const reserve = db.transaction((kind: Kind) => {
    const amount = config.reserve[kind];
    const m = month();
    const t = read(m);
    if (config.budget === 0 || t.spent + t.pending + amount > config.budget)
      return undefined;
    return (insert.get(m, Date.now(), kind, amount) as { id: number }).id;
  });

  return {
    config,
    /** Throws BudgetExceeded instead of starting a call. */
    begin(kind: Kind) {
      const id = reserve.immediate(kind);
      if (id === undefined) throw new BudgetExceeded();
      let done = false;
      return (tokens?: Partial<Tokens>) => {
        if (done) return;
        done = true;
        const t = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, ...tokens };
        // A failed call without usage keeps its reservation as cost, because
        // the provider may still have billed it.
        const value = tokens ? cost(t, config.rates) : config.reserve[kind];
        settle.run(value, t.input, t.output, t.cacheRead, t.cacheWrite, id);
      };
    },
    exhausted() {
      const t = read();
      return (
        config.budget === 0 || t.spent + t.pending + config.reserve.chat > config.budget
      );
    },
    report() {
      const m = month();
      return monthlyReport(m, read(m), config);
    },
  };
}

/** Handler for an already authenticated GET /api/usage. */
export function usageApi(db: Database, config = meterConfig()) {
  const meter = createMeter(db, config);
  return (request: Request) =>
    request.method === "GET"
      ? Response.json(meter.report(), {
          headers: { "Cache-Control": "no-store" },
        })
      : new Response(null, { status: 405, headers: { Allow: "GET" } });
}
