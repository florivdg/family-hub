<template>
  <svg class="sun" viewBox="0 0 64 64" aria-hidden="true">
    <g stroke="#f6b642" stroke-width="4" stroke-linecap="round">
      <path
        v-for="i in 12"
        :key="i"
        :transform="`rotate(${i * 30} 32 32)`"
        d="M32 3v4"
      />
    </g>
    <circle cx="32" cy="32" r="20" fill="#ffda73" />
    <path
      d="M24 30v2m16-2v2m-11 5q3 4 6 0"
      fill="none"
      stroke="#674121"
      stroke-width="2.8"
      stroke-linecap="round"
    />
    <path
      d="M20 36h3m18 0h3"
      stroke="#ffa66b"
      stroke-width="4"
      stroke-linecap="round"
    />
  </svg>
</template>
