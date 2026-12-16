import { currentParent } from "./session";
import { ref, watch } from "vue";
import { dateLabel } from "@/utils/calendarDisplay";
import { today } from "./clock";
import { shift } from "@/utils/dates";
import { serverMode } from "@/config";
import { tasks, schedule } from "./items";

// Pip talks to the server only in Bun mode.
// The Vite dev build keeps the local demo answers below.
export const pipLive = serverMode;
export const text = ref("");
// Demo conversation for the Vite build only. Server mode never uses it.
/** @typedef {{body:string,mine?:boolean,entries?:unknown[],to?:import("vue-router").RouteLocationRaw,label?:string}} DemoMessage */
/** @type {import("vue").Ref<DemoMessage[]>} */
export const messages = ref([]);

export async function copyMessage(body) {
  try {
    await navigator.clipboard.writeText(body);
    return true;
  } catch {
    return false;
  }
}

// The open thread per parent. The browser reloads on logout or account
// switch, so keeping this per parent id is enough to keep threads apart.
const threads = new Map();
const storageKey = (parent) => "kinly-pip-thread:" + parent;
const isId = (id) => (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null);
export function activeThread(parent) {
  let current = threads.get(parent);
  if (!current) {
    let saved = null;
    try {
      saved = isId(localStorage.getItem(storageKey(parent)));
    } catch {}
    current = ref(saved ?? crypto.randomUUID());
    watch(
      current,
      (id) => {
        try {
          localStorage.setItem(storageKey(parent), id);
        } catch {}
      },
      { immediate: true },
    );
    threads.set(parent, current);
  }
  return current;
}
export function newThread(parent) {
  activeThread(parent).value = crypto.randomUUID();
}

function pipHeaders(options) {
  return {
    "X-Kinly-Parent": currentParent.value?.id ?? "",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.method && options.method !== "GET" ? { "X-Kinly": "pip" } : {}),
    ...options.headers,
  };
}

export async function pipRequest(path = "", options = {}) {
  let response;
  try {
    response = await fetch("/api/pip" + path, {
      ...options,
      headers: pipHeaders(options),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new Error("Pip ist gerade nicht erreichbar.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      typeof body?.error === "string" && body.error
        ? body.error
        : response.status === 429
          ? "Pip braucht eine kurze Pause. Bitte gleich nochmal versuchen."
          : "Pip ist gerade nicht erreichbar.",
    );
  }
  if (response.status === 204 || response.status === 202) return null;
  return response.json();
}

// Keep polling while Pip writes an answer or applies a calendar change.
export const busy = (list = []) =>
  list.some((m) => m.status === "pending" || m.proposal?.state === "applying");

export function fileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}

export const fileKind = (name = "") =>
  /\.pdf$/i.test(name)
    ? "PDF"
    : /\.docx?$/i.test(name)
      ? "Word"
      : /\.pptx$/i.test(name)
        ? "PowerPoint"
        : "Datei";

export const suggestions = (route) =>
  pipLive
    ? ({
        Kalender: [
          "Was steht heute an?",
          "Trag Schwimmen am Freitag um 16 Uhr ein",
          "Verschieb den nächsten Termin um eine Stunde",
          "Wochenplan als PDF",
        ],
      }[route] ?? [
        "Was steht heute an?",
        "Wann haben wir diese Woche Zeit?",
        "Trag einen Termin für morgen ein",
        "Wochenplan als PDF",
        "Packliste als Word-Dokument",
      ])
    : ({
        Kalender: ["Tagesplan", "Morgen"],
        Aufgaben: ["Offene Aufgaben", "Tagesplan"],
      }[route] ?? ["Tagesplan", "Offene Aufgaben", "Abendessen"]);

export function send(q, context = today.value) {
  if (!q.trim()) return;
  const when = /\bmorgen\b/i.test(q)
    ? shift(today.value, 1)
    : /heute/i.test(q)
      ? today.value
      : context;
  const list = schedule(when);
  /** @type {DemoMessage} */
  let reply = {
    body: list.length
      ? `Eure Termine für ${dateLabel(when)}`
      : "Für diesen Tag ist noch nichts geplant.",
    entries: list,
    to: { path: "/kalender", query: { datum: when } },
    label: "Zum Kalender",
  };
  if (/to.?do|aufgabe|erledigen|zu tun|offen/i.test(q)) {
    const pending = tasks().filter((i) => !i.done);
    reply = {
      body: pending.length ? "Diese Aufgaben sind noch offen:" : "Alles erledigt!",
      entries: pending,
      to: "/aufgaben",
      label: "Alle Aufgaben",
    };
  } else if (/essen|koch|rezept|gericht/i.test(q))
    reply = {
      body: "Wie wär’s mit Tacos? Stellt warme Tortillas, Bohnen, geriebenen Käse, Avocado und Salsa auf den Tisch. Dann kann jeder seinen Taco selbst füllen.",
    };
  else if (!/heute|plan|kalender|termin|morgen|steht an|tagesablauf/i.test(q))
    reply = {
      body: "Frag mich nach euren Terminen für heute oder morgen, offenen Aufgaben oder einer Idee fürs Abendessen.",
    };

  messages.value.push({ body: q, mine: true }, reply);
  text.value = "";
}
