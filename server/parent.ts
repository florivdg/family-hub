import { importLegacyChat } from "./pip/api.ts";
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { authConfig, authentication, createParent } from "./auth.ts";
import { householdApi, profiles } from "./household.ts";

async function readPassword() {
  if (!process.stdin.isTTY)
    return (await Bun.stdin.text()).replace(/\r?\n$/, "");
  const rl = createInterface({
    input: process.stdin,
    output: new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    }),
    terminal: true,
  });
  try {
    process.stdout.write("Passwort (mindestens 12 Zeichen): ");
    const password = await rl.question("");
    process.stdout.write("\nPasswort wiederholen: ");
    if ((await rl.question("")) !== password)
      throw new Error("Die Passwörter stimmen nicht überein.");
    return password;
  } finally {
    rl.close();
    process.stdout.write("\n");
  }
}

async function main() {
  const local = Bun.argv.includes("--local");
  const dir = join(
    Bun.env.KINLY_DATA_DIR || ".kinly",
    local ? "local" : "family",
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new Database(join(dir, "kinly.sqlite"), { create: true });
  householdApi(db);
  const list = profiles(db);
  if (Bun.argv.includes("--import-chat")) {
    const args = Bun.argv.slice(2).filter((a) => a !== "--local");
    if (
      args.length !== 2 ||
      args[0] !== "--import-chat" ||
      !/^\d+$/.test(args[1]) ||
      list[Number(args[1])]?.role !== "parent"
    )
      throw new Error(
        "bun run parent [--local] --import-chat <Elternprofilnummer>",
      );
    const authDb = new Database(join(dir, "auth.sqlite"), { readonly: true });
    const user = authDb
      .query<{ id: string }, [number]>("SELECT id FROM user WHERE person=?")
      .get(Number(args[1]));
    authDb.close();
    if (!user) throw new Error("Zuerst ein Elternkonto anlegen.");
    console.log("Übernommene Gesprächsrunden:", importLegacyChat(db, user.id));
    db.close();
    return;
  }
  db.close();
  if (Bun.argv.includes("--list")) {
    for (const p of list) console.log(p.person, p.name, p.role);
    return;
  }
  const args = Bun.argv.slice(2).filter((a) => a !== "--local");
  const [slot, email] = args;
  if (args.length !== 2 || !/^\d+$/.test(slot) || !email?.includes("@"))
    throw new Error("bun run parent [--local] <Profilnummer> <E-Mail>");
  const profile = list[Number(slot)];
  if (profile?.role !== "parent")
    throw new Error("Bitte ein Elternprofil auswählen.");
  const config = authConfig(dir, local);
  const authDb = new Database(join(dir, "auth.sqlite"), { create: true });
  try {
    const auth = await authentication(authDb, config);
    const password = await readPassword();
    await createParent(auth, profile, email, password);
    console.log("Elternkonto eingerichtet für", profile.name);
  } finally {
    authDb.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
