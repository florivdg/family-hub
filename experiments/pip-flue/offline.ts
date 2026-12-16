import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
function fixtureBody(init?: RequestInit) {
  if (typeof init?.body !== "string") throw new Error("Expected a JSON body");
  return init.body;
}
import PptxGenJS from "pptxgenjs";
import { Document, Packer, Paragraph } from "docx";
import { PDFDocument } from "pdf-lib";
import type { Format } from "../../server/pip/artifacts.ts";
import { formats, filename, type WeekEvent } from "./artifacts.ts";

// Feed two scripted tool calls through the real Anthropic streaming adapter.
let prefix: string | undefined;
export const agentFetch = (async (_url, init) => {
  const { system, tools, messages, model } = JSON.parse(fixtureBody(init));
  assert.equal(system.at(-1).cache_control.type, "ephemeral");
  assert.equal(messages.at(-1).content.at(-1).cache_control.type, "ephemeral");
  const current = JSON.stringify({ tools, system });
  const name = prefix ? "create_files" : "read_week";
  if (prefix) {
    assert.equal(current, prefix);
    assert.match(JSON.stringify(messages), /Schwimmen/);
  }
  prefix = current;
  const events = [
    {
      type: "message_start",
      message: {
        id: "msg_" + name,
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
      content_block: { type: "tool_use", id: "toolu_" + name, name, input: {} },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta: { type: "input_json_delta", partial_json: "{}" },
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
      .map(
        (event) => "event: " + event.type + "\ndata: " + JSON.stringify(event) + "\n\n",
      )
      .join(""),
    { headers: { "content-type": "text/event-stream" } },
  );
}) as typeof fetch;

async function fixtureFile(format: Format, rows: WeekEvent[]) {
  const lines = [
    "Unsere Woche - Offline-Test",
    ...rows.map((e) => [e.day, e.time, e.title].join("   ")),
  ];
  if (format === "docx") {
    const doc = new Document({
      sections: [{ children: lines.map((line) => new Paragraph(line)) }],
    });
    return new Uint8Array(await Packer.toBuffer(doc));
  }
  if (format === "pdf") {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    lines.forEach((line, i) => page.drawText(line, { x: 40, y: 760 - i * 60, size: 18 }));
    return doc.save();
  }
  const pptx = new PptxGenJS();
  const slide = pptx.addSlide();
  lines.forEach((line, i) =>
    slide.addText(line, { x: 0.6, y: 0.6 + i, w: 9, h: 1, fontSize: 24 }),
  );
  return new Uint8Array((await pptx.write({ outputType: "arraybuffer" })) as ArrayBuffer);
}

async function message(files: Map<string, Uint8Array>, init?: RequestInit) {
  const { tools, container, messages, cache_control } = JSON.parse(fixtureBody(init));
  assert.deepEqual(cache_control, { type: "ephemeral", ttl: "5m" });
  const usage = {
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  };
  assert.equal(tools[0].name, "code_execution");
  assert.deepEqual(
    container.skills.map((s: { skill_id: string }) => s.skill_id),
    formats,
  );
  if (!container.id) {
    const prompt = messages[0].content;
    const rows: WeekEvent[] = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
    assert.deepEqual(
      rows.map((e) => e.title),
      ["Schwimmen", "Klavier"],
    );
    for (const format of formats) files.set(format, await fixtureFile(format, rows));
    return Response.json({
      usage,
      stop_reason: "pause_turn",
      container: { id: "demo" },
      content: [{ type: "text", text: "Preparing the files." }],
    });
  }
  assert.equal(container.id, "demo");
  assert.equal(messages[1].role, "assistant");
  return Response.json({
    usage,
    stop_reason: "end_turn",
    content: [
      {
        type: "bash_code_execution_tool_result",
        content: {
          type: "bash_code_execution_result",
          content: formats.map((format) => ({
            type: "bash_code_execution_output",
            file_id: "file_" + format,
          })),
        },
      },
    ],
  });
}
// Drive the real SDK's Messages and Files requests without a key or network.
function filePath(url: Request | string | URL) {
  return new URL(url instanceof Request ? url.url : url).pathname;
}
export function fixtureClient() {
  const files = new Map<string, Uint8Array>();
  return new Anthropic({
    apiKey: "offline",
    maxRetries: 0,
    fetch: async (url, init = {}) => {
      const path = filePath(url);
      if (init.method === "DELETE") return Response.json({ deleted: true });
      if (path === "/v1/messages") return message(files, init);
      const format = formats.find((f) => path.startsWith("/v1/files/file_" + f));
      assert.ok(format);
      const file = files.get(format);
      assert.ok(file);
      if (path === "/v1/files/file_" + format) {
        return Response.json({
          filename: filename(format),
          downloadable: true,
          size_bytes: file.length,
        });
      }
      assert.equal(path, "/v1/files/file_" + format + "/content");
      return new Response(new Uint8Array(file));
    },
  });
}
