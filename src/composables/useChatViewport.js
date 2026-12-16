import { onMounted, onUnmounted } from "vue";

// Some mobile keyboards shrink just the visual viewport, leaving 100dvh
// and the input underneath the keyboard. Leave pinch zoom to the browser.
export function useChatViewport() {
  const viewport = globalThis.visualViewport;
  const root = document.documentElement;
  function fit() {
    if (viewport?.scale === 1)
      root.style.setProperty("--chat-height", viewport.height + "px");
  }
  onMounted(() => {
    if (!viewport) return;
    fit();
    viewport.addEventListener("resize", fit);
  });
  onUnmounted(() => {
    viewport?.removeEventListener("resize", fit);
    root.style.removeProperty("--chat-height");
  });
}
