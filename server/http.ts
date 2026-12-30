import { BlockList, isIP } from "node:net";

type HttpOptions = {
  origin: string;
  local: boolean;
  files: Set<string>;
  photoRoot?: "public" | "dist";
  index: string;
  api: (request: Request) => Promise<Response>;
  signedIn: (request: Request) => Promise<boolean>;
  /** Socket addresses of reverse proxies whose X-Forwarded-For is trusted. */
  trustedProxies?: BlockList;
  /** Cheap liveness check for /healthz, e.g. a `SELECT 1`. */
  healthy?: () => boolean;
};

const securityHeaders: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
};

/** Strips the IPv4-mapped IPv6 prefix that Bun reports for IPv4 peers. */
function normalizeIP(address: string | undefined) {
  const value = address?.trim();
  if (!value) return undefined;
  return value.toLowerCase().startsWith("::ffff:") && value.includes(".")
    ? value.slice(7)
    : value;
}

/** Comma-separated addresses or CIDR ranges, e.g. "192.0.2.1, 172.16.0.0/12". */
export function parseTrustedProxies(value: string | undefined) {
  const list = new BlockList();
  for (const entry of (value ?? "").split(",").map((part) => part.trim())) {
    if (!entry) continue;
    const [address = "", prefix, ...rest] = entry.split("/");
    const family = isIP(address);
    const bits = family === 4 ? 32 : 128;
    const length = prefix === undefined ? bits : Number(prefix || NaN);
    if (
      !family ||
      rest.length ||
      !Number.isInteger(length) ||
      length < 0 ||
      length > bits
    )
      throw new Error("Invalid address in KINLY_TRUSTED_PROXIES: " + entry);
    list.addSubnet(address, length, family === 4 ? "ipv4" : "ipv6");
  }
  return list;
}
function trusts(list: BlockList, address: string) {
  const family = isIP(address);
  return family !== 0 && list.check(address, family === 4 ? "ipv4" : "ipv6");
}

const ipPattern = /^[0-9a-f:.]{2,45}$/i;

/**
 * The client address used for rate limiting. X-Forwarded-For is only read
 * when the TCP peer is a configured proxy, and then only its rightmost entry,
 * which that proxy wrote itself. Anything else a client sends is ignored.
 */
function clientAddress(
  request: Request,
  socketIP: string | undefined,
  trustedProxies: BlockList,
) {
  const peer = normalizeIP(socketIP);
  if (peer && trusts(trustedProxies, peer)) {
    const forwarded = normalizeIP(
      request.headers.get("x-forwarded-for")?.split(",").at(-1),
    );
    if (forwarded && ipPattern.test(forwarded)) return forwarded;
  }
  return peer ?? "127.0.0.1";
}

function secure(response: Response) {
  try {
    for (const [name, value] of Object.entries(securityHeaders))
      if (!response.headers.has(name)) response.headers.set(name, value);
    return response;
  } catch {
    // Some responses (e.g. Response.redirect) have immutable headers.
    const copy = new Response(response.body, response);
    for (const [name, value] of Object.entries(securityHeaders))
      if (!copy.headers.has(name)) copy.headers.set(name, value);
    return copy;
  }
}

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
    if (request.headers.has("origin") && request.headers.get("origin") !== origin)
      return new Response(null, { status: 403 });
  }
  return checkOrigin;
}

function health(request: Request, healthy?: () => boolean) {
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405 });
  let ok = true;
  try {
    ok = healthy ? healthy() : true;
  } catch {
    ok = false;
  }
  return new Response(ok ? "ok\n" : "unavailable\n", {
    status: ok ? 200 : 503,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function httpHandler({
  origin,
  local,
  files,
  photoRoot = "dist",
  index,
  api,
  signedIn,
  trustedProxies = new BlockList(),
  healthy,
}: HttpOptions) {
  const checkOrigin = originGuard(origin, local);
  async function photo(request: Request, pathname: string) {
    if (!(await signedIn(request))) return new Response(null, { status: 401 });
    if (files.has(pathname.slice(1)))
      return new Response(Bun.file(photoRoot + pathname), {
        headers: { "Cache-Control": "private, no-store" },
      });
    return new Response(null, { status: 404 });
  }
  function serveFile(request: Request, pathname: string) {
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405 });
    const name = pathname.slice(1);
    if (name === "sw.js" || name === "manifest.webmanifest") return pwaFile(name, files);
    if (name !== "index.html" && files.has(name))
      return new Response(Bun.file("dist/" + name), {
        // Vite puts a content hash into every name below assets/.
        headers: {
          "Cache-Control": name.startsWith("assets/")
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        },
      });
    return new Response(index, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      },
    });
  }
  async function route(request: Request, clientIP?: string) {
    const url = new URL(request.url);
    const { pathname } = url;
    // Before the origin check so container and proxy probes need no Host.
    if (pathname === "/healthz") return health(request, healthy);
    const denied = checkOrigin(request, url);
    if (denied) return denied;
    if (pathname.startsWith("/api/")) {
      request.headers.set(
        "x-forwarded-for",
        clientAddress(request, clientIP, local ? new BlockList() : trustedProxies),
      );
      const response = await api(request);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    if (/^\/\d+\.jpg$/.test(pathname)) return photo(request, pathname);
    return serveFile(request, pathname);
  }
  return async function handle(request: Request, clientIP?: string) {
    const response = secure(await route(request, clientIP));
    if (!local)
      response.headers.set(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
    return response;
  };
}

function pwaFile(name: string, files: Set<string>) {
  if (!files.has(name)) return new Response(null, { status: 404 });
  return new Response(Bun.file("dist/" + name), {
    headers: {
      "Content-Type":
        name === "sw.js" ? "text/javascript; charset=utf-8" : "application/manifest+json",
      "Cache-Control": "no-cache",
    },
  });
}
