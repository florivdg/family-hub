import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { zipSync, strToU8 } from "fflate";
import Anthropic from "@anthropic-ai/sdk";
function fixtureBody(init?: RequestInit) {
  if (typeof init?.body !== "string") throw new Error("Expected a JSON body");
  return init.body;
}
import { startPip } from "./agent.ts";
import { localCalendar } from "../local-calendar.ts";
import { householdApi } from "../household.ts";
import { apply, readWeek } from "./actions.ts";

function toolStream(index: number, model: string, name: string, input: object) {
  const events = [
    {
      type: "message_start",
      message: {
        id: "msg_" + index,
        type: "message",
        role: "assistant",
        model,
        content: [],
        usage: { input_tokens: 100, output_tokens: 0 },
      },
    },
    {
      type: "content_block_start",
      index: 0,
      content_block: {
        type: "tool_use",
        id: "toolu_" + index,
        name,
        input: {},
      },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta: {
        type: "input_json_delta",
        partial_json: JSON.stringify(input),
      },
    },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: "tool_use", stop_sequence: null },
      usage: { output_tokens: 10 },
    },
    { type: "message_stop" },
  ];
  return new Response(
    events
      .map((e) => "event: " + e.type + "\ndata: " + JSON.stringify(e) + "\n\n")
      .join(""),
    { headers: { "content-type": "text/event-stream" } },
  );
}
function scriptedTools(day: string, id: string) {
  const calls = [
    ["read_week", { day }],
    ["propose_event", { action: "update", id, time: "16:30" }],
    ["create_files", { brief: "Wochenplan", formats: ["docx", "pdf"] }],
  ] as const;
  let index = 0;
  const transport = (async (_url, init) => {
    const { system, model, messages } = JSON.parse(fixtureBody(init));
    expect(model).toBe("claude-haiku-5-5");
    expect(system.at(-1).cache_control.type).toBe("ephemeral");
    expect(messages.at(-1).content.at(-1).cache_control.type).toBe("ephemeral");
    if (index === 1) expect(JSON.stringify(messages)).toContain("Schwimmen");
    const [name, input] = calls[index++];
    return toolStream(index, model, name, input);
  }) as typeof fetch;
  return { transport, count: () => index };
}
function documentClient(deleted: string[] = []) {
  return new Anthropic({
    apiKey: "offline",
    maxRetries: 0,
    fetch: async (url, init) => {
      const path = new URL(url instanceof Request ? url.url : url).pathname;
      if (init && init.method === "DELETE") {
        deleted.push(path);
        return Response.json({ deleted: true });
      }
      if (path === "/v1/messages") {
        const body = JSON.parse(fixtureBody(init));
        expect(body.cache_control).toEqual({ type: "ephemeral", ttl: "5m" });
        expect(body.model).toBe("claude-haiku-5-5");
        expect(
          body.container.skills.map((s: { skill_id: string }) => s.skill_id),
        ).toEqual(["docx", "pdf"]);
        return Response.json({
          usage: { cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
          stop_reason: "end_turn",
          content: [
            {
              type: "bash_code_execution_tool_result",
              content: {
                type: "bash_code_execution_result",
                content: [{ file_id: "file_docx" }, { file_id: "file_pdf" }],
              },
            },
          ],
        });
      }
      const ext = path.includes("file_docx") ? "docx" : "pdf";
      if (path.endsWith("/content"))
        return new Response(
          ext === "pdf"
            ? "%PDF-fixture"
            : new Uint8Array(
                zipSync({ "word/document.xml": strToU8("<w:t>Test</w:t>") }),
              ),
        );
      return Response.json({
        filename: "plan." + ext,
        downloadable: true,
        size_bytes: 100,
      });
    },
  });
}
// Only the Anthropic HTTP responses are simulated. Exercise Flue's real
// streaming, tool schema, cache breakpoints and the SDK file download path.
test("Haiku adapter reads, proposes a reschedule and generates two documents", async () => {
  const db = new Database(":memory:");
  const services = { calendar: localCalendar(db), household: householdApi(db) };
  const day = "2026-12-16";
  await services.calendar(
    new Request("http://kinly/api/events", {
      method: "POST",
      headers: { "X-Kinly": "calendar" },
      body: JSON.stringify({
        title: "Schwimmen",
        day,
        time: "09:00",
        duration: 45,
      }),
    }),
  );
  const id = (await readWeek(services, day)).events[0].id;
  const { transport, count } = scriptedTools(day, id);
  const deleted: string[] = [];
  const client = documentClient(deleted);
  const old = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "offline";
  const runtime = startPip(services, db, { transport, client });
  try {
    const ask = (message: string) =>
      runtime.respond({ message, history: "", day, id: crypto.randomUUID() });
    const plan = await ask("Verschiebe Schwimmen auf 16:30");
    expect(plan.change?.summary).toContain("16:30");
    expect((await readWeek(services, day)).events[0].time).toBe("09:00");
    expect(await apply(services, plan.change!)).toBe(true);
    expect((await readWeek(services, day)).events[0]).toMatchObject({
      time: "16:30",
      duration: 45,
    });
    const generated = await ask("Erstelle Word und PDF");
    expect(generated.files?.map((f) => f.name)).toEqual(["Pip.docx", "Pip.pdf"]);
    expect(count()).toBe(3);
    expect(deleted).toEqual(["/v1/files/file_docx", "/v1/files/file_pdf"]);
    // Every Flue request (including ones the fixture rejects) and the
    // document request are booked and no reservation stays open.
    const usage = runtime.usage();
    expect(usage.calls).toBeGreaterThanOrEqual(count() + 1);
    expect(usage).toMatchObject({
      documentCalls: 1,
      pending: 0,
      tokens: { input: 300, output: 30 },
    });
  } finally {
    await runtime.stop();
    db.close();
    if (old === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = old;
  }
}, 20000);

test("an exhausted monthly budget answers without calling the provider", async () => {
  const db = new Database(":memory:");
  const services = { calendar: localCalendar(db), household: householdApi(db) };
  let calls = 0;
  const transport = (async () => {
    calls++;
    throw new Error("unexpected");
  }) as unknown as typeof fetch;
  const old = process.env.PIP_MONTHLY_BUDGET_USD;
  process.env.PIP_MONTHLY_BUDGET_USD = "0";
  const runtime = startPip(services, db, { transport, client: documentClient() });
  try {
    const answer = await runtime.respond({
      message: "Hallo",
      history: "",
      day: "2026-12-16",
      id: crypto.randomUUID(),
    });
    expect(answer.body).toContain("Budget");
    expect(calls).toBe(0);
  } finally {
    await runtime.stop();
    db.close();
    if (old === undefined) delete process.env.PIP_MONTHLY_BUDGET_USD;
    else process.env.PIP_MONTHLY_BUDGET_USD = old;
  }
});
