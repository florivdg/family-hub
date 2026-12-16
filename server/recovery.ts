import type { Database } from "bun:sqlite";
import { validateParentPassword, type Auth } from "./auth.ts";
import type { Profile } from "./household.ts";

// Better Auth 1.7 stores both pending 2FA and device trust by user ID.
// Passkey challenges instead carry userData in JSON. Anonymous challenges
// have no owner and still require an existing credential to authenticate.
function revokeAccess(db: Database, userId: string) {
  db.run("DELETE FROM session WHERE userId = ?", [userId]);
  db.run(
    `DELETE FROM verification WHERE identifier IN (
       SELECT '2fa-attempts-' || identifier FROM verification
       WHERE value = ? AND identifier GLOB '2fa-*'
     )`,
    [userId],
  );
  db.run(
    `DELETE FROM verification WHERE value = ?
       OR CASE WHEN json_valid(value) THEN json_extract(value, '$.userData.id') END = ?`,
    [userId, userId],
  );
}

function removeFactors(db: Database, userId: string, now: string) {
  db.run("DELETE FROM twoFactor WHERE userId = ?", [userId]);
  db.run("DELETE FROM passkey WHERE userId = ?", [userId]);
  db.run("UPDATE user SET twoFactorEnabled = 0, updatedAt = ? WHERE id = ?", [
    now,
    userId,
  ]);
}

function credential(db: Database, person: number) {
  const credentials = db
    .query<{ id: string; userId: string; password: string | null }, [number]>(
      `SELECT a.id, a.userId, a.password FROM account a
       JOIN user u ON u.id = a.userId
       WHERE u.person = ? AND a.providerId = 'credential'`,
    )
    .all(person);
  const current = credentials[0];
  if (credentials.length !== 1 || !current.password)
    throw new Error("Kein eindeutiges Elternkonto mit Passwort gefunden.");
  return { ...current, password: current.password };
}

export async function recoverParent(
  db: Database,
  auth: Auth,
  profile: Profile,
  action: "reset" | "recover",
  password: string,
) {
  if (profile.role !== "parent") throw new Error("Kein Elternprofil.");
  validateParentPassword(password);
  const current = credential(db, profile.person);
  const ctx = await auth.$context;
  if (await ctx.password.verify({ hash: current.password, password }))
    throw new Error("Bitte ein neues Passwort verwenden.");
  const hash = await ctx.password.hash(password);

  // The adapter's separate async operations cannot provide one synchronous
  // Bun SQLite transaction across credentials, sessions and plugin tables.
  db.transaction(() => {
    const now = new Date().toISOString();
    const result = db.run(
      `UPDATE account SET password = ?, updatedAt = ?
       WHERE id = ? AND password = ? AND providerId = 'credential'
       AND userId = ? AND userId = (SELECT id FROM user WHERE person = ?)`,
      [hash, now, current.id, current.password, current.userId, profile.person],
    );
    if (result.changes !== 1)
      throw new Error("Das Elternkonto wurde zwischenzeitlich geändert.");
    revokeAccess(db, current.userId);
    if (action === "recover") removeFactors(db, current.userId, now);
  }).immediate();
}
