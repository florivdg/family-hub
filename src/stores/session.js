import { ref } from "vue";
import { createAuthClient } from "better-auth/vue";
import { twoFactorClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";

/** Set in main before mounting: {id, name, email, person, twoFactorEnabled} or null. */
export const currentParent = ref(null);

export const AUTH_CHANGE_KEY = "kinly-auth-change";

// Same-origin default (/api/auth). Creating the client performs no requests.
export const authClient = createAuthClient({
  plugins: [twoFactorClient(), passkeyClient()],
  // Resolve fetch per call so tests can stub it after this module loaded.
  fetchOptions: { customFetchImpl: (...args) => globalThis.fetch(...args) },
});

function nonce() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Tell other tabs that the session changed. The value carries no data. */
export function broadcastAuthChange() {
  try {
    localStorage.setItem(AUTH_CHANGE_KEY, nonce());
  } catch {}
}

/** After a successful sign-in: reload in place so main picks up the session. */
export function completeLogin() {
  broadcastAuthChange();
  window.location.reload();
}

export async function logout() {
  try {
    const { error } = await authClient.signOut();
    if (error) throw new Error();
  } catch {
    window.alert(
      "Abmeldung fehlgeschlagen. Bitte Verbindung prüfen und erneut versuchen.",
    );
    return;
  }
  currentParent.value = null;
  broadcastAuthChange();
  window.location.assign("/");
}

/** Map Better Auth error codes to German messages. */
export function authMessage(error, fallback = "Das hat nicht geklappt.") {
  const code = error?.code ?? "";
  const known = {
    INVALID_EMAIL_OR_PASSWORD: "E-Mail oder Passwort stimmt nicht.",
    INVALID_PASSWORD: "Das Passwort stimmt nicht.",
    INVALID_CODE: "Der Code stimmt nicht.",
    INVALID_TWO_FACTOR_COOKIE:
      "Die Anmeldung ist abgelaufen. Bitte noch einmal von vorn.",
    TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE:
      "Zu viele Versuche. Bitte noch einmal von vorn anmelden.",
    BACKUP_CODES_NOT_ENABLED: "Für dieses Konto gibt es keine Backup-Codes.",
    INVALID_BACKUP_CODE: "Der Backup-Code stimmt nicht.",
    TOTP_NOT_ENABLED: "Die Authenticator-App ist nicht eingerichtet.",
    AUTH_CANCELLED: "Abgebrochen.",
    PASSKEY_NOT_FOUND: "Dieser Passkey ist nicht bekannt.",
  };
  if (known[code]) return known[code];
  if (error?.status === 429) return "Zu viele Versuche. Bitte kurz warten.";
  return fallback;
}
