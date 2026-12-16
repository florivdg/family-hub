<template>
  <svg viewBox="0 0 40 40" width="38">
    <g fill="#b89bff">
      <ellipse
        v-for="i in 7"
        :key="i"
        cx="20"
        cy="12"
        rx="8"
        ry="11"
        :transform="`rotate(${(i * 360) / 7} 20 20)`"
      />
    </g>
    <path
      d="M14 17v2m12-2v2m-10 5q4 5 8 0"
      fill="none"
      stroke="#2a1944"
      stroke-width="2.6"
      stroke-linecap="round"
    />
  </svg>
</template>
