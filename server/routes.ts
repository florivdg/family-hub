import type { Database } from "bun:sqlite";
import type { Auth } from "./auth.ts";
import { profiles } from "./household.ts";
import type { Services } from "./pip/actions.ts";
import type { Respond } from "./pip/agent.ts";
import { pipApi } from "./pip/api.ts";
import { wallApi } from "./wall.ts";

const deny = (status: number) => new Response(null, { status });
const authPaths = new Set(
  [
    "sign-in/email",
    "get-session",
    "sign-out",
    "change-password",
    "passkey/generate-authenticate-options",
    "passkey/verify-authentication",
    "passkey/generate-register-options",
    "passkey/verify-registration",
    "passkey/list-user-passkeys",
    "passkey/delete-passkey",
    "passkey/update-passkey",
    "two-factor/enable",
    "two-factor/disable",
    "two-factor/verify-totp",
    "two-factor/verify-backup-code",
    "two-factor/generate-backup-codes",
  ].map((name) => "/api/auth/" + name),
);

export function routes(
  db: Database,
  services: Services,
  auth: Auth,
  respond?: Respond,
) {
  const wall = wallApi(db, services);
  const pip = pipApi(db, services, respond);
  async function events(request: Request) {
    if (["POST", "PATCH"].includes(request.method)) {
      const item = (await request
        .clone()
        .json()
        .catch(() => null)) as { person?: number } | null;
      if (
        !item ||
        (item.person !== undefined &&
          item.person !== -1 &&
          !profiles(db)[item.person])
      )
        return deny(400);
    }
    return services.calendar(request);
  }
  function parentResource(request: Request, pathname: string, owner: string) {
    if (pathname.startsWith("/api/walls")) return wall.manage(request, owner);
    if (pathname.startsWith("/api/pip")) {
      // A stale tab must never post a draft to a different parent's session.
      const expected = request.headers.get("X-Kinly-Parent");
      if (expected !== null && expected !== owner) return deny(403);
      return pip(request, owner);
    }
    if (pathname.startsWith("/api/household"))
      return services.household(request);
    if (pathname.startsWith("/api/events")) return events(request);
    return deny(404);
  }
  return async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/auth/")) {
      if (!authPaths.has(pathname)) return deny(404);
      return auth.handler(request);
    }
    if (pathname === "/api/wall/week") return wall.week(request);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return deny(401);
    const { user } = session;
    const profile = profiles(db)[user.person];
    if (profile?.role !== "parent") return deny(403);
    if (pathname === "/api/me")
      return Response.json({
        id: user.id,
        name: profile.name,
        email: user.email,
        person: profile.person,
        twoFactorEnabled: !!user.twoFactorEnabled,
      });
    return parentResource(request, pathname, user.id);
  };
}
