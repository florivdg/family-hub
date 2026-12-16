import { dataDir } from "./data-dir.ts";
import { parentCommand } from "./parent-command.ts";
import { importLegacyChat } from "./pip/api.ts";
import { Database } from "bun:sqlite";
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

function importChat(db: Database, dir: string, person: number) {
  const authDb = new Database(join(dir, "auth.sqlite"), { readonly: true });
  try {
    const user = authDb
      .query<{ id: string }, [number]>("SELECT id FROM user WHERE person=?")
      .get(person);
    if (!user) throw new Error("Zuerst ein Elternkonto anlegen.");
    console.log("Übernommene Gesprächsrunden:", importLegacyChat(db, user.id));
  } finally {
    authDb.close();
  }
}
function readCommand(dir: string) {
  const db = new Database(join(dir, "kinly.sqlite"), { create: true });
  householdApi(db);

  try {
    const list = profiles(db);
    const command = parentCommand(
      Bun.argv.slice(2).filter((a) => a !== "--local"),
      list,
    );
    if (command.action === "list") {
      for (const p of list) console.log(p.person, p.name, p.role);
      return;
    }
    if (command.action === "import")
      return importChat(db, dir, command.profile.person);
    return command;
  } finally {
    db.close();
  }
}
async function main() {
  const local = Bun.argv.includes("--local");
  const dir = dataDir(local);
  const command = readCommand(dir);
  if (!command) return;
  const { profile, email } = command;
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
