<script setup>
import { vertexShader, fragmentShader } from "./velvet";
import { shallowRef } from "vue";
const body = { BODY: 1 };
const arms = shallowRef(/** @type {import("three").Group[]} */ ([]));
const feet = shallowRef(/** @type {import("three").Mesh[]} */ ([]));
function wave(lift, flutter, tuck) {
  for (const arm of arms.value) {
    const side = Math.sign(arm.position.x);
    arm.rotation.z = side * lift * (1.45 + side * flutter);
  }
  for (const foot of feet.value) {
    const side = Math.sign(foot.position.x);
    foot.position.y = -0.778 + tuck * 0.095;
    foot.rotation.z = side * (0.17 + tuck * 0.44);
    foot.rotation.x = 0.1 + tuck * 0.45;
  }
}
defineExpose({ wave });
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
    <TresGroup ref="arms" :position="[s * 0.77, -0.18, 0.334]">
      <TresMesh
        :position="[s * 0.055, -0.127, 0]"
        :rotation="[0, 0, s * 0.54]"
        :scale="[0.154, 0.237, 0.175]"
      >
        <TresSphereGeometry :args="[1, 20, 14]" />
        <TresShaderMaterial
          :vertex-shader="vertexShader"
          :fragment-shader="fragmentShader"
        />
      </TresMesh>
    </TresGroup>
    <TresMesh
      ref="feet"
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
