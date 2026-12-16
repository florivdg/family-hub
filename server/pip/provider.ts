import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import type { Meter, Tokens } from "./usage.ts";

export const MODEL = "claude-haiku-5-5";

// Every model request, including Flue tool turns and any retry, passes this
// wrapper. It reserves budget before the request and books reported usage.
function metered<S extends { result(): Promise<{ usage: Tokens }> }>(
  meter: Meter | undefined,
  call: () => S,
) {
  if (!meter) return call();
  const finish = meter.begin("chat");
  let stream: S;
  try {
    stream = call();
  } catch (error) {
    finish();
    throw error;
  }
  void stream
    .result()
    .then(
      (message) => finish(message.usage),
      () => finish(),
    )
    .catch(() => console.error("Pip usage could not be recorded."));
  return stream;
}

// Pi translates short retention into Claude's native ephemeral cache breakpoints.
// Inject the offline transport only in tests, keeping the real request serializer.
export function pipProvider(
  transport?: typeof fetch,
  meter?: Meter,
): ReturnType<typeof anthropicProvider> {
  const provider = anthropicProvider();
  const settings = {
    cacheRetention: "short",
    ...(transport && { fetch: transport }),
  } as const;
  return {
    ...provider,
    stream: (model, context, options) =>
      metered(meter, () =>
        provider.stream<"anthropic-messages">(model, context, {
          ...options,
          ...settings,
        }),
      ),
    streamSimple: (model, context, options) =>
      metered(meter, () =>
        provider.streamSimple(model, context, { ...options, ...settings }),
      ),
  };
}
