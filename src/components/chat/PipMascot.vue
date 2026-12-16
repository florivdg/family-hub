<script>
// Paint the plush texture once, back to front, with a repeatable strand pattern.
let texture;
function plush() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 600;
  const ctx = canvas.getContext("2d");
  ctx.translate(300, 333);
  ctx.scale(1, 0.87);
  let seed = 113;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = "#b695ff";
  ctx.beginPath();
  ctx.arc(0, 0, 245, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = "round";
  for (let i = 0; i < 72000; i++) {
    const z = i / 72000,
      r = Math.sqrt(1 - z * z),
      a = rand() * 6.2832;
    const x = r * Math.cos(a),
      y = r * Math.sin(a);
    const light = 0.52 * z - 0.68 * y - 0.34 * x;
    const noise = rand() * 50 - 25;
    ctx.strokeStyle = `rgb(${161 + light * 76 + noise},${118 + light * 88 + noise},${240 + light * 35 + noise * 0.6})`;
    ctx.lineWidth = 1 + rand() * 2.6;
    const len = 12 + rand() * 26;
    const dx = x * len + Math.sin(y * 12 + x * 9) * 7 + rand() * 14 - 7,
      dy = y * len + rand() * 18 - 6;
    ctx.beginPath();
    ctx.moveTo(x * 243, y * 243);
    ctx.quadraticCurveTo(
      x * 243 + dx * 0.6 + rand() * 10 - 5,
      y * 243 + dy * 0.35,
      x * 243 + dx,
      y * 243 + dy,
    );
    ctx.stroke();
  }
  texture = canvas;
  return canvas;
}
</script>
<script setup>
import { ref, onMounted } from "vue";
const canvas = ref(null);
onMounted(() =>
  canvas.value.getContext("2d").drawImage(texture || plush(), 0, 0),
);
</script>
<template>
  <button class="pip" aria-label="Mit Pip chatten">
    <canvas width="600" height="600" ref="canvas" />
    <svg viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <linearGradient id="leaf" x2=".4" y2="1">
          <stop stop-color="#c6ee68" />
          <stop offset=".56" stop-color="#83c63a" />
          <stop offset="1" stop-color="#479224" />
        </linearGradient>
        <radialGradient id="blush">
          <stop stop-color="#ff8daf" />
          <stop offset="1" stop-color="#ff8daf" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="eye" cx=".28" cy=".2" r=".75">
          <stop stop-color="#614635" />
          <stop offset=".6" stop-color="#25150e" />
          <stop offset="1" stop-color="#160d08" />
        </radialGradient>
      </defs>
      <path fill="url(#leaf)" d="M81 36C65 40 42 21 51 14S80 20 81 36" />
      <path
        fill="url(#leaf)"
        d="M78 36C78 15 98 -3 111 5C124 16 101 34 78 36"
      />
      <g v-for="x in [54, 106]" :key="x">
        <ellipse
          :cx="x + (x < 80 ? -10 : 10)"
          cy="101"
          rx="17"
          ry="11"
          fill="url(#blush)"
        />
        <g class="eyes">
          <ellipse :cx="x" cy="85" rx="6.4" ry="9.4" fill="url(#eye)" />
          <circle :cx="x - 1.6" cy="81.5" r="1.7" fill="#fff" />
        </g>
      </g>

      <path
        d="M73 94Q80 105 87 94"
        fill="none"
        stroke="#382013"
        stroke-width="3.6"
        stroke-linecap="round"
      />
    </svg>
    <i />
    <i />
    <i />
  </button>
</template>
