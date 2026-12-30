// Only the Vite frontend gets the public Portless route. Bun keeps the API
// on an ephemeral loopback port and validates the original Host and Origin.
export function startVite(apiPort: number, origin: string) {
  return Bun.spawn(
    [
      "bun",
      "run",
      "vite",
      "--host",
      "127.0.0.1",
      "--port",
      Bun.env.PORT || "3000",
      "--strictPort",
    ],
    {
      env: { ...Bun.env, KINLY_DEV_API_PORT: String(apiPort), KINLY_DEV_ORIGIN: origin },
      stdio: ["inherit", "inherit", "inherit"],
    },
  );
}
