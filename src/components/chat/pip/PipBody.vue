<script setup>
import { vertexShader, fragmentShader } from "./velvet";
const body = { BODY: 1 };
</script>
<template>
  <TresMesh :scale="[0.94, 0.83, 0.8]">
    <TresSphereGeometry :args="[1, 48, 32]" />
    <TresShaderMaterial
      :defines="body"
      :vertex-shader="vertexShader"
      :fragment-shader="fragmentShader"
    />
  </TresMesh>
  <template v-for="s in [-1, 1]" :key="s">
    <TresMesh
      :position="[s * 0.825, -0.307, 0.334]"
      :rotation="[0, 0, s * 0.54]"
      :scale="[0.154, 0.237, 0.175]"
    >
      <TresSphereGeometry :args="[1, 20, 14]" />
      <TresShaderMaterial
        :vertex-shader="vertexShader"
        :fragment-shader="fragmentShader"
      />
    </TresMesh>
    <TresMesh
      :position="[s * 0.405, -0.778, 0.27]"
      :rotation="[0.1, 0, s * 0.17]"
      :scale="[0.213, 0.145, 0.226]"
    >
      <TresSphereGeometry :args="[1, 20, 14]" />
      <TresShaderMaterial
        :vertex-shader="vertexShader"
        :fragment-shader="fragmentShader"
      />
    </TresMesh>
  </template>
</template>
