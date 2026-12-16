type HttpOptions = {
  origin: string;
  local: boolean;
  files: Set<string>;
  index: string;
  api: (request: Request) => Promise<Response>;
  signedIn: (request: Request) => Promise<boolean>;
};

function originGuard(origin: string, local: boolean) {
  const expected = new URL(origin);
  function localHost(request: Request, url: URL) {
    const host = request.headers.get("host");
    if (host === expected.host) return;
    if (host === "127.0.0.1:" + expected.port && request.method === "GET")
      return Response.redirect(origin + url.pathname + url.search, 307);
    return new Response(null, { status: 403 });
  }
  function checkOrigin(request: Request, url: URL) {
    if (local) {
      const denied = localHost(request, url);
      if (denied) return denied;
    }
    if (
      request.headers.has("origin") &&
      request.headers.get("origin") !== origin
    )
      return new Response(null, { status: 403 });
  }
  return checkOrigin;
}
export function httpHandler({
  origin,
  local,
  files,
  index,
  api,
  signedIn,
}: HttpOptions) {
  const checkOrigin = originGuard(origin, local);
  async function photo(request: Request, pathname: string) {
    if (!(await signedIn(request))) return new Response(null, { status: 401 });
    if (files.has(pathname.slice(1)))
      return new Response(Bun.file("dist" + pathname), {
        headers: { "Cache-Control": "private, no-store" },
      });
    return new Response(null, { status: 404 });
  }
  function serveFile(request: Request, pathname: string) {
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405 });
    const name = pathname.slice(1);
    if (name === "sw.js" || name === "manifest.webmanifest")
      return pwaFile(name, files);
    if (name !== "index.html" && files.has(name))
      return new Response(Bun.file("dist/" + name));
    return new Response(index, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
      },
    });
  }
  return async function handle(request: Request, clientIP?: string) {
    const url = new URL(request.url);
    const { pathname } = url;
    const denied = checkOrigin(request, url);
    if (denied) return denied;
    if (pathname.startsWith("/api/")) {
      if (local)
        request.headers.set("x-forwarded-for", clientIP ?? "127.0.0.1");
      const response = await api(request);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    if (/^\/\d+\.jpg$/.test(pathname)) return photo(request, pathname);
    return serveFile(request, pathname);
  };
}

function pwaFile(name: string, files: Set<string>) {
  if (!files.has(name)) return new Response(null, { status: 404 });
  return new Response(Bun.file("dist/" + name), {
    headers: {
      "Content-Type":
        name === "sw.js"
          ? "text/javascript; charset=utf-8"
          : "application/manifest+json",
      "Cache-Control": "no-cache",
    },
  });
}
