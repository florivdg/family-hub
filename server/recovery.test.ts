import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import { routes } from "./routes.ts";
import { authConfig, authentication, type Auth } from "./auth.ts";

const email = "test@example.test";
const other = "second@example.test";
const reset = ["--reset-password", "0"];
const recover = ["--recover-account", "0", "--remove-factors"];
const signIn = "sign-in/email";
const verify = "two-factor/verify-totp";
let clientNumber = 0;

function browser(auth: Auth, origin: string) {
  const headers = new Headers({
    origin,
    "content-type": "application/json",
    "x-forwarded-for": "198.51.100." + ++clientNumber,
  });
  const cookies = new Map<string, string>();
  return async (path: string, data?: object) => {
    headers.set("cookie", [...cookies.values()].join("; "));
    const res = await auth.handler(
      new Request(origin + "/api/auth/" + path, {
        method: data ? "POST" : "GET",
        headers,
        body: JSON.stringify(data),
      }),
    );
    for (const cookie of res.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      cookies.set(pair.split("=")[0], pair);
    }
    return res;
  };
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "kinly-test-"));
  function cli(args: string[], input: string, success = true) {
    const result = Bun.spawnSync({
      cmd: [
        process.execPath,
        "--no-env-file",
        join(import.meta.dir, "parent.ts"),
        "--local",
        ...args,
      ],
      env: { KINLY_DATA_DIR: root, PATH: process.env.PATH },
      stdin: Buffer.from(input + "\n"),
    });
    const output = result.stdout.toString() + result.stderr.toString();
    expect(output.includes(input)).toBeFalse();
    expect(result.exitCode).toBe(success ? 0 : 1);
    return output;
  }
  const password = crypto.randomUUID();
  cli(["0", email], password);
  const local = join(root, "local");
  const db = new Database(join(local, "auth.sqlite"), { readwrite: true });
  const config = authConfig(local, true, false);
  return {
    cli,
    db,
    password,
    config,
    [Symbol.dispose]() {
      db.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}

async function enroll(
  call: ReturnType<typeof browser>,
  password: string,
  address = email,
) {
  expect((await call(signIn, { email: address, password })).ok).toBeTrue();
  const response = await call("two-factor/enable", { password });
  const { totpURI, backupCodes } = (await response.json()) as {
    totpURI: string;
    backupCodes: string[];
  };
  const secret = new URL(totpURI).searchParams.get("secret")!;
  const code = await createOTP(base32.decode(secret)).totp();
  expect((await call(verify, { code })).ok).toBeTrue();
  return { code, secret, backupCodes };
}

function seedPasskeys(db: Database) {
  db.run(`INSERT INTO passkey (id, publicKey, userId, credentialID, counter, deviceType, backedUp)
    SELECT id, 'test', id, id, 0, 'singleDevice', 0 FROM user`);
}

test("CLI resets revoke sessions, pending challenges and trusted cookies while preserving other parents", async () => {
  using f = fixture();
  const { cli, db, config, password } = f;
  const auth = await authentication(db, config);
  const client = () => browser(auth, config.origin);
  const secondPassword = crypto.randomUUID();
  cli(["1", other], secondPassword);
  const second = client();
  await enroll(second, secondPassword, other);
  const pendingOther = client();
  await pendingOther(signIn, { email: other, password: secondPassword });
  const challenges = () => db.query("SELECT id FROM verification ORDER BY id").all();
  const otherChallenges = challenges();
  expect(otherChallenges).toHaveLength(2);
  seedPasskeys(db);
  const first = client();
  const factors = await enroll(first, password);
  const trusted = client();
  await trusted(signIn, { email, password });
  expect(
    (await trusted(verify, { code: factors.code, trustDevice: true })).ok,
  ).toBeTrue();
  const pending = client();
  await pending(signIn, { email, password });
  expect(
    db.query("SELECT id FROM verification WHERE identifier GLOB 'trust-device-*'").all(),
  ).toHaveLength(1);
  expect((await first("passkey/generate-register-options")).ok).toBeTrue();

  const changed = crypto.randomUUID();
  const output = cli(reset, changed);
  for (const value of [
    password,
    config.secret,
    email,
    factors.secret,
    ...factors.backupCodes,
  ])
    expect(output.includes(value)).toBeFalse();
  expect(challenges()).toEqual(otherChallenges);
  expect(await (await first("get-session")).json()).toBeNull();
  expect(await (await trusted("get-session")).json()).toBeNull();
  expect((await pending(verify, { code: factors.code })).ok).toBeFalse();
  expect((await client()(signIn, { email, password })).ok).toBeFalse();
  expect(
    await (await trusted(signIn, { email, password: changed })).json(),
  ).toMatchObject({ twoFactorRedirect: true });
  expect(
    (
      await trusted("two-factor/verify-backup-code", {
        code: factors.backupCodes[0],
        trustDevice: true,
      })
    ).ok,
  ).toBeTrue();
  expect(db.query("SELECT id FROM passkey").all()).toHaveLength(2);

  const replacement = crypto.randomUUID();
  cli(recover, replacement);
  expect(await (await trusted("get-session")).json()).toBeNull();
  expect(challenges()).toEqual(otherChallenges);
  expect(
    db.query("SELECT person FROM user JOIN twoFactor ON user.id=twoFactor.userId").all(),
  ).toEqual([{ person: 1 }]);
  expect(
    db.query("SELECT person FROM user JOIN passkey ON user.id=passkey.userId").all(),
  ).toEqual([{ person: 1 }]);
  expect((await client()(signIn, { email, password: changed })).ok).toBeFalse();
  const restored = client();
  expect((await restored(signIn, { email, password: replacement })).ok).toBeTrue();
  expect(await (await restored("get-session")).json()).toMatchObject({
    user: { person: 0, twoFactorEnabled: false },
  });
  expect(await (await second("get-session")).json()).toMatchObject({
    user: { person: 1, twoFactorEnabled: true },
  });
  await enroll(client(), replacement);
  expect(
    await (await trusted(signIn, { email, password: replacement })).json(),
  ).toMatchObject({ twoFactorRedirect: true });
  expect(
    (await trusted("two-factor/verify-backup-code", { code: factors.backupCodes[1] })).ok,
  ).toBeFalse();
});

test("invalid recovery and failed cleanup leave credentials, sessions and keys intact", async () => {
  using f = fixture();
  const { cli, password, db, config } = f;
  const auth = await authentication(db, config);
  const call = browser(auth, config.origin);
  await call(signIn, { email, password });
  seedPasskeys(db);
  for (const bad of ["short", "x".repeat(129), password, "two\nlines-of-input"])
    cli(recover, bad, false);
  cli(["--reset-password", "1"], crypto.randomUUID(), false);
  cli(["--recover-account", "2", "--remove-factors"], crypto.randomUUID(), false);
  db.run(`CREATE TRIGGER stop_delete BEFORE DELETE ON passkey BEGIN
    SELECT RAISE(ABORT, 'sensitive diagnostic'); END`);
  expect(cli(recover, crypto.randomUUID(), false)).not.toContain("sensitive diagnostic");
  expect(await (await call("get-session")).json()).toMatchObject({ user: { person: 0 } });
  expect((await browser(auth, config.origin)(signIn, { email, password })).ok).toBeTrue();
  expect(db.query("SELECT id FROM passkey").all()).toHaveLength(1);
});

test("only the CLI can provision or recover a parent", async () => {
  using f = fixture();
  const { db, config, cli } = f;
  expect(cli(["--list"], crypto.randomUUID())).toContain("parent");
  expect(cli(["--import-chat", "0"], crypto.randomUUID())).toContain("Gesprächsrunden");
  const auth = await authentication(db, config);
  const unused = async () => new Response(null, { status: 500 });
  const api = routes(db, { calendar: unused, household: unused }, auth);
  for (const path of [
    "request-password-reset",
    "reset-password",
    "reset-password/example",
    "recover-account",
    "sign-up/email",
  ]) {
    const req = new Request(config.origin + "/api/auth/" + path, {
      method: path.includes("example") ? "GET" : "POST",
    });
    expect((await api(req)).status).toBe(404);
  }
});

test("an existing account database cannot silently receive a replacement secret", () => {
  const dir = mkdtempSync(join(tmpdir(), "kinly-auth-secret-"));
  try {
    new Database(join(dir, "auth.sqlite"), { create: true }).close();
    expect(() => authConfig(dir, true)).toThrow("Incomplete account storage");
    expect(() => authConfig(dir, true, false)).toThrow("Incomplete account storage");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
