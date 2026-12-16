import { onScopeDispose, ref, watch } from "vue";

const key = "kinly-pip-muted";
function muted() {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function note(audio: AudioContext, frequency: number, delay: number) {
  const start = audio.currentTime + delay;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = frequency;
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.048, start + 0.015);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(start + 0.34);
}

export function usePipChime() {
  const sound = ref(!muted());
  let audio: AudioContext | undefined;
  let release: ReturnType<typeof setTimeout> | undefined;
  let last = -Infinity;
  function close() {
    clearTimeout(release);
    void audio?.close().catch(() => {});
    audio = undefined;
  }
  watch(sound, (enabled) => {
    if (!enabled) close();
    try {
      localStorage.setItem(key, String(!enabled));
    } catch {
      // The switch still works without device storage.
    }
  });
  onScopeDispose(close);
  function ring() {
    audio ??= new AudioContext();
    void audio.resume().catch(close);
    note(audio, 659, 0);
    note(audio, 988, 0.11);
    clearTimeout(release);
    release = setTimeout(close, 1200);
  }
  // Only called by a deliberate activation, never by the idle animation.
  function chime() {
    if (!sound.value || performance.now() - last < 650) return;
    last = performance.now();
    try {
      ring();
    } catch {
      close();
    }
  }
  return { sound, chime };
}
