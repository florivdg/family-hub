import { ref } from "vue";
/** @type {import("vue").Ref<{id:string,name:string,email:string,person:number,twoFactorEnabled:boolean}|null>} */
export const currentParent = ref(null);

export const AUTH_CHANGE_KEY = "kinly-auth-change";

export async function identity() {
  const response = await fetch("/api/me", { cache: "no-store" });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error();
  return response.json();
}

// A server-side sign-out or a different parent's session invalidates this tab.
export async function checkSession(parentId, reload) {
  if (document.hidden) return;
  try {
    const user = await identity();
    if (user?.id !== parentId) reload();
  } catch {
    // Retry on the next visibility change or interval.
  }
}
