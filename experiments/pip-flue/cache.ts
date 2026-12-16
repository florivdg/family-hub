import assert from "node:assert/strict";
import { normalizeContext, type AssistantMessage } from "@earendil-works/pi-ai";
import { MODEL, pipProvider } from "../../server/pip/provider.ts";

// Opt-in, billable check of the same provider as the worker. Use a longer
// synthetic calendar here so normal family prompts can stay concise.
const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) throw new Error("Cache test needs ANTHROPIC_API_KEY");
const provider = pipProvider();
const model = provider.getModels().find((m) => m.id === MODEL);
assert.ok(model);
const schedule = Array.from({ length: 60 }, (_, i) => ({
  day: "2026-12-" + (14 + (i % 7)),
  title: "Testtermin " + i,
  time: 10 + (i % 10) + ":00",
}));
for (const day of [14, 15]) {
  const request = normalizeContext({
    systemPrompt:
      "Answer with the number of events on the requested date. Synthetic calendar: " +
      JSON.stringify(schedule),
    messages: [
      { role: "user", content: "2026-12-" + day, timestamp: Date.now() },
    ],
  });
  const reply: AssistantMessage = await provider
    .streamSimple(model, request, {
      apiKey,
      maxTokens: 10,
      signal: AbortSignal.timeout(30_000),
    })
    .result();
  assert.notEqual(reply.stopReason, "error", "Claude cache check failed");
  const { cacheRead, cacheWrite } = reply.usage;
  console.log("Claude prompt tokens", { cacheRead, cacheWrite });
  if (day === 15)
    assert.ok(cacheRead > 0, "Expected a cache hit on the second request");
}
