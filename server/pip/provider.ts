import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";

export const MODEL = "claude-haiku-5-5";

// Pi translates short retention into Claude's native ephemeral cache breakpoints.
// Inject the offline transport only in tests, keeping the real request serializer.
export function pipProvider(
  transport?: typeof fetch,
): ReturnType<typeof anthropicProvider> {
  const provider = anthropicProvider();
  const settings = {
    cacheRetention: "short",
    ...(transport && { fetch: transport }),
  } as const;
  return {
    ...provider,
    stream: (model, context, options) =>
      provider.stream<"anthropic-messages">(model, context, {
        ...options,
        ...settings,
      }),
    streamSimple: (model, context, options) =>
      provider.streamSimple(model, context, { ...options, ...settings }),
  };
}
