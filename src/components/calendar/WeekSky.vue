<script setup lang="ts">
defineProps<{ night: boolean }>();
</script>
<template>
  <svg v-if="night" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M32 6a26 26 0 1 0 26 34A23 23 0 0 1 32 6Z" fill="#ffdf91" />
    <path d="M45 5q1 8 7 9-6 1-7 9-1-8-7-9 6-1 7-9" fill="#fff1bc" />
    <path d="M56 22q1 5 5 6-4 1-5 6-1-5-5-6 4-1 5-6" fill="#c4a4ff" />
    <g transform="rotate(18 24 38)">
      <path
        d="M14 34q2 3 5 0m9 0q2 3 5 0m-12 6q3 3 6 0"
        fill="none"
        stroke="#674121"
        stroke-width="2.5"
        stroke-linecap="round"
      />
      <path
        d="M13 40h2m17 0h2"
        stroke="#ffa66b"
        stroke-width="4"
        stroke-linecap="round"
      />
    </g>
  </svg>
  <svg v-else viewBox="0 0 64 64" aria-hidden="true" style="rotate: -10deg">
    <g stroke="#f6b642" stroke-width="4" stroke-linecap="round">
      <path v-for="i in 12" :key="i" :transform="`rotate(${i * 30} 32 32)`" d="M32 3v4" />
    </g>
    <circle cx="32" cy="32" r="20" fill="#ffda73" />
    <path
      d="M24 30v2m16-2v2m-11 5q3 4 6 0"
      fill="none"
      stroke="#674121"
      stroke-width="2.8"
      stroke-linecap="round"
    />
    <path d="M20 36h3m18 0h3" stroke="#ffa66b" stroke-width="4" stroke-linecap="round" />
  </svg>
</template>
