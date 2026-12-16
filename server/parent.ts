import { dataDir } from "./data-dir.ts";
import { parentCommand } from "./parent-command.ts";
import { recoverParent } from "./recovery.ts";
import { importLegacyChat } from "./pip/api.ts";
import { Database } from "bun:sqlite";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { type Auth, authConfig, authentication, createParent } from "./auth.ts";
import { householdApi, profiles, type Profile } from "./household.ts";

async function readPassword() {
  if (!process.stdin.isTTY) return (await Bun.stdin.text()).replace(/\r?\n$/, "");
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
  const args = Bun.argv.slice(2).filter((a) => a !== "--local");
  const recovering = ["--reset-password", "--recover-account"].includes(args[0]);
  const db = new Database(join(dir, "kinly.sqlite"), {
    readonly: recovering,
    create: !recovering,
  });
  try {
    if (!recovering) householdApi(db);
    const list = profiles(db);
    const command = parentCommand(args, list);
    if (command.action === "list") {
      list.forEach((p) => console.log(p.person, p.name, p.role));
      return;
    }
    if (command.action === "import") return importChat(db, dir, command.profile.person);
    return command;
  } finally {
    db.close();
  }
}

async function runRecovery(
  db: Database,
  auth: Auth,
  profile: Profile,
  action: "reset" | "recover",
) {
  console.log("Neues Passwort für Elternprofil", profile.person);
  if (action === "recover")
    console.log("Alle Passkeys, Authenticator- und Backup-Codes werden entfernt.");
  const password = await readPassword();
  try {
    await recoverParent(db, auth, profile, action, password);
  } catch {
    // Never forward database or crypto diagnostics to the terminal.
    throw new Error(
      "Zurücksetzen fehlgeschlagen. Bestehendes Elternkonto und neues Passwort (12–128 Zeichen, eine Zeile) prüfen.",
    );
  }
  console.log("Passwort geändert und Sitzungen beendet für Profil", profile.person);
  if (action === "recover") console.log("Bitte Anmeldefaktoren neu einrichten.");
}

async function main() {
  const local = Bun.argv.includes("--local");
  using storage = dataDir(local, "reader");
  const { dir } = storage;
  const command = readCommand(dir);
  if (!command) return;
  const { profile, action } = command;
  const config = authConfig(dir, local, action === "create");
  const authDb = new Database(join(dir, "auth.sqlite"), {
    readwrite: true,
    create: action === "create",
  });
  try {
    const auth = await authentication(authDb, config);
    if (action !== "create") {
      await runRecovery(authDb, auth, profile, action);
      return;
    }
    await createParent(auth, profile, command.email, await readPassword());
    console.log("Elternkonto eingerichtet für", profile.name);
  } finally {
    authDb.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
