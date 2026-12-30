// Portless assigns a URL per checkout. Caddy can terminate HTTPS on 443
// while forwarding to the HTTP proxy on its private port.
export function localOrigin({
  PORT,
  PORTLESS_URL,
  PORTLESS_PUBLIC_HTTPS,
}: Record<string, string | undefined>) {
  if (!PORTLESS_URL) return "http://localhost:" + (PORT || 3000);
  const url = new URL(PORTLESS_URL);
  if (!url.hostname.endsWith(".localhost") || !["http:", "https:"].includes(url.protocol))
    throw new Error("Kinly development requires a local Portless URL.");
  if (PORTLESS_PUBLIC_HTTPS === "1") {
    url.protocol = "https:";
    url.port = "";
  }
  return url.origin;
}
