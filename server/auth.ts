import { Database } from "bun:sqlite";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { twoFactor } from "better-auth/plugins/two-factor";
import { passkey } from "@better-auth/passkey";
import * as v from "valibot";
import type { Profile } from "./household.ts";

export function authConfig(dir: string, local: boolean) {
  const origin = local
    ? "http://localhost:" + (Bun.env.PORT || 3000)
    : Bun.env.BETTER_AUTH_URL;
  if (
    !origin ||
    new URL(origin).origin !== origin ||
    (!local && !origin.startsWith("https://"))
  )
    throw new Error(
      "Set BETTER_AUTH_URL to the public HTTPS origin without a trailing slash.",
    );
  const path = join(dir, "auth.secret");
  if (!existsSync(path))
    writeFileSync(path, randomBytes(48).toString("base64url"), {
      mode: 0o600,
      flag: "wx",
    });
  return { origin, secret: readFileSync(path, "utf8") };
}

export async function authentication(
  database: Database,
  config: { origin: string; secret: string },
) {
  const { origin, secret } = config;
  const auth = betterAuth({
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

// Called only by the server CLI. There is no HTTP provisioning route.
export async function createParent(
  auth: Auth,
  profile: Profile,
  email: string,
  password: string,
) {
  if (profile.role !== "parent")
    throw new Error("Children cannot have login accounts.");
  const address = v.parse(
    v.pipe(v.string(), v.trim(), v.toLowerCase(), v.email()),
    email,
  );
  if (password.length < 12 || password.length > 128)
    throw new Error("Use a password of 12 to 128 characters.");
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
