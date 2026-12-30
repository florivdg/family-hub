import { Database } from "bun:sqlite";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { twoFactor } from "better-auth/plugins/two-factor";
import { passkey } from "@better-auth/passkey";
import * as v from "valibot";
import type { Profile } from "./household.ts";
import { localOrigin } from "./local-origin.ts";

export function authConfig(dir: string, local: boolean, createSecret = true) {
  const origin = local ? localOrigin(Bun.env) : Bun.env.BETTER_AUTH_URL;
  if (
    !origin ||
    new URL(origin).origin !== origin ||
    (!local && !origin.startsWith("https://"))
  )
    throw new Error(
      "Set BETTER_AUTH_URL to the public HTTPS origin without a trailing slash.",
    );
  const path = join(dir, "auth.secret");
  if (existsSync(join(dir, "auth.sqlite")) !== existsSync(path))
    throw new Error(
      "Incomplete account storage. Restore matching auth.sqlite and auth.secret from backup.",
    );
  if (createSecret && !existsSync(path))
    writeFileSync(path, randomBytes(48).toString("base64url"), {
      mode: 0o600,
      flag: "wx",
    });
  const secret = readFileSync(path, "utf8");
  if (secret.length < 32)
    throw new Error("Invalid auth.secret. Restore the original secret from backup.");
  return { origin, secret };
}

export const freshSeconds = 600;
function deviceHooks(database: Database): BetterAuthOptions["databaseHooks"] {
  function forgetDevices(id: string) {
    database.run(
      "DELETE FROM verification WHERE value = ? AND identifier GLOB 'trust-device-*'",
      [id],
    );
  }
  return {
    user: {
      update: {
        after: async (user, ctx) => {
          if (ctx?.path === "/two-factor/disable") forgetDevices(user.id);
        },
      },
    },
    account: {
      update: {
        after: async (account, ctx) => {
          if (ctx?.path === "/change-password") forgetDevices(account.userId);
        },
      },
    },
  };
}
export async function authentication(
  database: Database,
  config: { origin: string; secret: string },
) {
  const { origin, secret } = config;
  database.run("PRAGMA secure_delete = ON");
  database.run("PRAGMA busy_timeout = 5000");
  const auth = betterAuth({
    session: { freshAge: freshSeconds },
    databaseHooks: deviceHooks(database),
    appName: "Kinly",
    database,
    baseURL: origin,
    secret,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    disabledPaths: [
      "/sign-up/email",
      "/request-password-reset",
      "/reset-password",
      "/delete-user",
      "/update-user",
      "/change-email",
    ],
    user: {
      additionalFields: {
        person: { type: "number", required: true, unique: true, input: false },
      },
    },
    rateLimit: { enabled: true },
    advanced: {
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
      cookiePrefix: "kinly",
      useSecureCookies: origin.startsWith("https:"),
    },
    plugins: [
      twoFactor({ issuer: "Kinly", skipVerificationOnEnable: false }),
      passkey({
        rpName: "Kinly",
        rpID: new URL(origin).hostname,
        origin,
        registration: { requireSession: true },
        authenticatorSelection: {
          userVerification: "required",
          residentKey: "required",
        },
      }),
    ],
  });
  const migration = await getMigrations(auth.options);
  await migration.runMigrations();
  return auth;
}
export type Auth = Awaited<ReturnType<typeof authentication>>;

export function validateParentPassword(password: string) {
  if (password.length < 12 || password.length > 128 || /[\r\n\0]/.test(password))
    throw new Error("Use a password of 12 to 128 characters on one line.");
}

// Called only by the server CLI. There is no HTTP provisioning route.
export async function createParent(
  auth: Auth,
  profile: Profile,
  email: string,
  password: string,
) {
  if (profile.role !== "parent") throw new Error("Children cannot have login accounts.");
  const address = v.parse(
    v.pipe(v.string(), v.trim(), v.toLowerCase(), v.email()),
    email,
  );
  validateParentPassword(password);
  const ctx = await auth.$context;
  if (
    (await ctx.internalAdapter.findUserByEmail(address)) ||
    (await ctx.adapter.findOne({
      model: "user",
      where: [{ field: "person", value: profile.person }],
    }))
  )
    throw new Error("Email or parent profile already linked.");
  const hash = await ctx.password.hash(password);
  const user = await ctx.internalAdapter.createUser(
    {
      name: profile.name,
      email: address,
      emailVerified: true,
      person: profile.person,
    },
    { method: "email-password" },
  );
  try {
    await ctx.internalAdapter.linkAccount({
      providerId: "credential",
      userId: user.id,
      accountId: user.id,
      password: hash,
    });
  } catch (error) {
    await ctx.internalAdapter.deleteUser(user.id);
    throw error;
  }
  return user.id;
}
