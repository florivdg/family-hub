import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { generateKeyPairSync, sign, randomBytes, createHash } from "node:crypto";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { encodeCBOR, type CBORType } from "@levischuck/tiny-cbor";
import { Temporal } from "@js-temporal/polyfill";
import { authentication, createParent } from "./auth.ts";
import { householdApi, profiles } from "./household.ts";
import { localCalendar } from "./local-calendar.ts";
import { routes } from "./routes.ts";

const origin = "http://localhost:3000";
const login = { email: "parent@example.test", password: crypto.randomUUID() };
const signIn = "/auth/sign-in/email";

let network = 0;
async function setup() {
  const db = new Database(":memory:");
  const auth = await authentication(db, {
    origin,
    secret: randomBytes(48).toString("base64url"),
  });
  const api = routes(
    db,
    { household: householdApi(db), calendar: localCalendar(db) },
    auth,
  );
  const people = profiles(db);
  const id = await createParent(auth, people[0], login.email, login.password);
  function client() {
    const ip = "192.0.2." + ++network;
    const jar = new Map<string, string>();
    return async (
      path: string,
      body?: object,
      headers: Record<string, string> = {},
      method = body ? "POST" : "GET",
    ) => {
      const response = await api(
        new Request(origin + "/api" + path, {
          method,
          headers: {
            origin,
            "x-forwarded-for": ip,
            cookie: [...jar.values()].join("; "),
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...headers,
          },
          body: body ? JSON.stringify(body) : undefined,
        }),
      );
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(";")[0];
        const key = pair.split("=")[0];
        if (pair === key + "=") jar.delete(key);
        else jar.set(key, pair);
      }
      return response;
    };
  }
  return { auth, people, id, client, db };
}

test("only provisioned parents can log in", async () => {
  const { auth, people, id, client, db } = await setup();
  const call = client();
  for (const path of [
    "/me",
    "/events",
    "/household",
    "/pip",
    "/usage",
    "/walls",
    "/wall/week",
  ])
    expect((await call(path)).status).toBe(401);
  expect((await call("/auth/sign-up/email", { ...login, name: "Other" })).status).toBe(
    404,
  );
  expect((await call("/auth/passkey/generate-register-options")).ok).toBeFalse();
  expect(
    createParent(auth, people[2], "kid@example.test", login.password),
  ).rejects.toThrow("Children");
  expect(
    createParent(auth, people[0], "other@example.test", login.password),
  ).rejects.toThrow("linked");
  expect((await call(signIn, { ...login, password: "wrong-password" })).ok).toBeFalse();
  expect((await call(signIn, login)).status).toBe(200);
  expect(await (await call("/usage")).json()).toMatchObject({
    estimate: true,
    currency: "USD",
  });
  expect(await (await call("/me")).json()).toMatchObject({
    id,
    person: 0,
    twoFactorEnabled: false,
  });
  db.close();
});
test("TOTP enrollment and recovery gate password sessions", async () => {
  const { client, id, db } = await setup();
  const call = client();
  await call(signIn, login);
  const setupResult = await call("/auth/two-factor/enable", {
    password: login.password,
    issuer: "Kinly",
  });
  expect(setupResult.status).toBe(200);
  const { totpURI, backupCodes } = (await setupResult.json()) as {
    totpURI: string;
    backupCodes: string[];
  };
  const secret = base32.decode(new URL(totpURI).searchParams.get("secret")!);
  const verify = "/auth/two-factor/verify-totp";
  expect((await call(verify, { code: await createOTP(secret).totp() })).status).toBe(200);
  expect(await (await call("/me")).json()).toMatchObject({
    twoFactorEnabled: true,
  });
  expect((await call("/auth/sign-out", {})).ok).toBeTrue();
  expect((await call("/me")).status).toBe(401);
  const next = client();
  expect(await (await next(signIn, login)).json()).toMatchObject({
    twoFactorRedirect: true,
  });
  expect((await next("/me")).status).toBe(401);
  expect((await next(verify, { code: "invalid" })).ok).toBeFalse();
  expect((await next("/me")).status).toBe(401);
  expect(
    (
      await next("/auth/two-factor/verify-backup-code", {
        code: backupCodes[0],
        trustDevice: true,
      })
    ).ok,
  ).toBeTrue();
  expect((await next("/me")).status).toBe(200);
  const authenticator = client();
  expect(await (await authenticator(signIn, login)).json()).toMatchObject({
    twoFactorRedirect: true,
  });
  expect(
    (await authenticator(verify, { code: await createOTP(secret).totp() })).ok,
  ).toBeTrue();
  expect(await (await authenticator("/me")).json()).toMatchObject({
    id,
    twoFactorEnabled: true,
  });
  const trusted = () =>
    db.query("SELECT id FROM verification WHERE identifier GLOB 'trust-device-*'").all();
  expect(trusted()).toHaveLength(1);
  expect(
    (await authenticator("/auth/two-factor/disable", { password: login.password })).ok,
  ).toBeTrue();
  expect(trusted()).toHaveLength(0);
  db.close();
});

test("passkey changes need a recent login", async () => {
  const { db, client } = await setup();
  const call = client();
  await call(signIn, login);
  db.run("UPDATE session SET createdAt=?", [new Date(Date.now() - 700000).toISOString()]);
  expect((await call("/auth/passkey/delete-passkey", { id: "none" })).status).toBe(403);
  expect((await call("/auth/passkey/generate-register-options")).status).toBe(403);
  db.close();
});

function softwareAuthenticator(rpId: string) {
  // A software authenticator with an ES256 credential and no attestation.
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const jwk = publicKey.export({ format: "jwk" });
  const credential = randomBytes(32);
  const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");
  const hash = (b: Uint8Array | string) => createHash("sha256").update(b).digest();
  const clientData = (type: string, challenge: string) =>
    Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const response = (data: object) => ({
    response: {
      id: b64(credential),
      rawId: b64(credential),
      type: "public-key",
      clientExtensionResults: {},
      response: data,
    },
  });
  const rp = hash(rpId);
  const cose = encodeCBOR(
    new Map<number, CBORType>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, Buffer.from(jwk.x!, "base64url")],
      [-3, Buffer.from(jwk.y!, "base64url")],
    ]),
  );
  const authData = Buffer.concat([
    rp,
    Buffer.from([0x45]),
    Buffer.alloc(20),
    Buffer.from([0, credential.length]),
    credential,
    cose,
  ]);
  const attestationObject = encodeCBOR(
    new Map<string, CBORType>([
      ["fmt", "none"],
      ["attStmt", new Map()],
      ["authData", authData],
    ]),
  );
  return { response, clientData, b64, hash, rp, privateKey, attestationObject };
}
test("a signed WebAuthn registration and passwordless assertion log in the right parent", async () => {
  const { client, id, db } = await setup();
  const account = client();
  await account(signIn, login);
  const options = (await (
    await account("/auth/passkey/generate-register-options")
  ).json()) as {
    challenge: string;
    rp: { id: string };
    authenticatorSelection: { userVerification: string };
  };
  expect(options.rp.id).toBe("localhost");
  expect(options.authenticatorSelection.userVerification).toBe("required");
  const { response, clientData, b64, hash, rp, privateKey, attestationObject } =
    softwareAuthenticator(options.rp.id);
  const registration = await account(
    "/auth/passkey/verify-registration",
    response({
      attestationObject: b64(attestationObject),
      clientDataJSON: b64(clientData("webauthn.create", options.challenge)),
      transports: ["internal"],
    }),
  );
  expect(registration.status).toBe(200);
  const next = client();
  const challenge = (await (
    await next("/auth/passkey/generate-authenticate-options")
  ).json()) as { challenge: string; userVerification: string };
  expect(challenge.userVerification).toBe("required");
  const data = clientData("webauthn.get", challenge.challenge);
  const assertion = Buffer.concat([rp, Buffer.from([5, 0, 0, 0, 1])]);
  const signature = sign("sha256", Buffer.concat([assertion, hash(data)]), privateKey);
  const body = response({
    authenticatorData: b64(assertion),
    clientDataJSON: b64(data),
    signature: b64(signature),
  });
  expect((await next("/auth/passkey/verify-authentication", body)).status).toBe(200);
  expect(await (await next("/me")).json()).toMatchObject({ id });
  db.close();
});

type Client = ReturnType<Awaited<ReturnType<typeof setup>>["client"]>;
async function addChildEvent(db: Database, call: Client) {
  const members = profiles(db).map((p) => p.name);
  const add = await call(
    "/household/family",
    { members: [...members, "Mia"] },
    { "X-Kinly": "household", "If-Match": "0" },
    "PUT",
  );
  expect(add.ok).toBeTrue();
  expect(profiles(db)[4].role).toBe("child");
  const day = Temporal.Now.plainDateISO("Europe/Berlin").toString();
  const event = {
    title: "Schwimmen",
    day,
    time: "15:00",
    duration: 45,
    person: 4,
    emoji: "🤿",
    notes: "private",
  };
  expect((await call("/events", event, { "X-Kinly": "calendar" })).status).toBe(201);
  expect(
    (await call("/events", { ...event, person: 5 }, { "X-Kinly": "calendar" })).status,
  ).toBe(400);
  return event;
}
test("a child can be assigned events, a revocable wall link can only read the limited week", async () => {
  const { client, db } = await setup();
  const call = client(),
    display = client();
  await call(signIn, login);
  const event = await addChildEvent(db, call);
  const { day } = event;
  const headers = { "X-Kinly": "wall" };
  const { token, id } = (await (
    await call("/walls", { label: "Küche" }, headers)
  ).json()) as { token: string; id: string };
  expect(token).toHaveLength(43);
  expect(await (await call("/walls")).text()).not.toContain(token);
  const bearer = { Authorization: "Bearer " + token };
  for (const path of ["/me", "/events", "/household", "/pip", "/walls", "/usage"])
    expect((await display(path, undefined, bearer)).status).toBe(401);
  const wall = "/wall/week";
  expect((await display(wall, {}, bearer)).status).toBe(405);
  expect((await display(wall + "?offset=5", undefined, bearer)).status).toBe(400);
  const schedule = await display(wall, undefined, bearer);
  expect(await schedule.json()).toMatchObject({
    today: day,
    events: [
      {
        day,
        title: event.title,
        initial: "M",
        time: event.time,
        duration: event.duration,
        startMs: Temporal.ZonedDateTime.from(day + "T15:00[Europe/Berlin]")
          .epochMilliseconds,
        person: 4,
        emoji: event.emoji,
        allDay: false,
      },
    ],
  });
  const { events } = (await (await display(wall, undefined, bearer)).json()) as {
    events: object[];
  };
  expect(Object.keys(events[0]).sort()).toEqual([
    "allDay",
    "day",
    "duration",
    "emoji",
    "initial",
    "person",
    "startMs",
    "time",
    "title",
  ]);
  expect((await call("/walls/" + id, undefined, headers, "DELETE")).status).toBe(204);
  expect((await display(wall, undefined, bearer)).status).toBe(401);
  db.close();
});

test("separate password sessions cannot see the other parent's imported conversation", async () => {
  const { auth, people, id, client, db } = await setup();
  const other = { email: "second@example.test", password: crypto.randomUUID() };
  await createParent(auth, people[1], other.email, other.password);
  db.run(
    "INSERT INTO pip_turns (id, message, day, body, status) VALUES ('legacy','Example','2026-03-26','Answer','done')",
  );
  const { importLegacyChat } = await import("./pip/api.ts");
  expect(importLegacyChat(db, id)).toBe(1);
  const first = client(),
    second = client();
  expect((await first(signIn, login)).ok).toBeTrue();
  expect((await second(signIn, other)).ok).toBeTrue();
  expect(await (await second("/me")).json()).toMatchObject({ person: 1 });
  const list = (await (await first("/pip")).json()) as {
    threads: { id: string }[];
  };
  const url = "/pip/threads/" + list.threads[0].id;
  expect(await (await second("/pip")).json()).toMatchObject({ threads: [] });
  expect(await (await second(url)).json()).toMatchObject({ messages: [] });
  expect(
    (await second("/pip", {}, { "X-Kinly-Parent": id, "X-Kinly": "pip" })).status,
  ).toBe(403);
  expect(
    (
      await first("/auth/change-password", {
        currentPassword: login.password,
        newPassword: crypto.randomUUID(),
        revokeOtherSessions: true,
      })
    ).ok,
  ).toBeTrue();
  expect(await (await first("/me")).json()).toMatchObject({ id });
  db.close();
});
