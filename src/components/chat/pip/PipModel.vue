<script setup>
import { shallowRef, watch } from "vue";
import { useLoop } from "@tresjs/core";
import { QuadraticBezierCurve3, Vector3, MathUtils } from "three";
import { vertexShader, fragmentShader } from "./velvet";

const props = defineProps({ gaze: Object, active: Boolean });
const emit = defineEmits(["ready"]);
const pet = shallowRef(),
  sprout = shallowRef(),
  eyes = shallowRef();
const smile = new QuadraticBezierCurve3(
  new Vector3(-0.092, -0.069, 0.797),
  new Vector3(0, -0.209, 0.806),
  new Vector3(0.092, -0.069, 0.797),
);
const body = { BODY: 1 },
  leaf = { LEAF: 1 };
let first = true;
const { onBeforeRender, onRender, stop, start } = useLoop();
watch(
  () => props.active,
  (active) => (active ? start() : stop()),
);
onRender(() => {
  if (first) {
    first = false;
    emit("ready");
  }
  if (!props.active) stop();
});
let t = 0;
onBeforeRender(({ delta: frameTime }) => {
  if (!pet.value) return;
  // Don't jump through the animation after a paused tab or a slow frame.
  const delta = Math.min(frameTime, 0.05);
  t += delta;
  const pose = pet.value;
  const breath = Math.sin(t * 1.72);
  pose.position.y = -0.14 + 0.034 * breath;
  pose.rotation.y = MathUtils.damp(
    pose.rotation.y,
    props.gaze.x * 0.34 + 0.062 * Math.sin(t * 0.95),
    7,
    delta,
  );
  pose.rotation.x = MathUtils.damp(
    pose.rotation.x,
    props.gaze.y * 0.19 - 0.026 * breath,
    7,
    delta,
  );
  pose.rotation.z = -0.039 * Math.cos(t * 1.17) - pose.rotation.y * 0.25;
  pose.scale.y = 1 + 0.012 * breath;
  sprout.value.rotation.z = 0.057 * Math.sin(t * 1.72 - 0.8);
  // Let the eyes lead the slower head turn.
  const focus = eyes.value.position;
  focus.x = MathUtils.damp(focus.x, props.gaze.x * 0.036, 14, delta);
  focus.y = MathUtils.damp(focus.y, 0.055 - props.gaze.y * 0.028, 14, delta);
  const blink = Math.abs((t % 4.6) - 3.1);
  eyes.value.scale.y =
    0.075 + 0.925 * MathUtils.smoothstep(blink, 0.014, 0.107);
});
</script>
<template>
  <TresGroup ref="pet" :position="[0, -0.14, 0]">
    <TresMesh :scale="[0.94, 0.83, 0.8]">
      <TresSphereGeometry :args="[1, 48, 32]" />
      <TresShaderMaterial
        :defines="body"
        :vertex-shader="vertexShader"
        :fragment-shader="fragmentShader"
      />
    </TresMesh>
    <TresGroup ref="sprout" :position="[0, 0.79, 0]">
      <TresMesh
        v-for="s in [-1, 1]"
        :key="s"
        :position="s === 1 ? [0.217, 0.206, 0] : [-0.19, 0.133, 0.008]"
        :rotation="[0.25, s * 0.12, s === 1 ? 0.79 : -0.58]"
        :scale="s === 1 ? [0.337, 0.148, 0.115] : [0.276, 0.126, 0.11]"
      >
        <TresSphereGeometry :args="[1, 24, 16]" />
        <TresShaderMaterial
          :defines="leaf"
          :vertex-shader="vertexShader"
          :fragment-shader="fragmentShader"
        />
      </TresMesh>
    </TresGroup>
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
    <TresGroup ref="eyes" :position="[0, 0.055, 0]">
      <TresGroup
        v-for="s in [-1, 1]"
        :key="s"
        :position="[s * 0.31, 0, 0.751]"
        :rotation="[0, s * 0.26, 0]"
      >
        <TresMesh :scale="[0.091, 0.127, 0.067]">
          <TresSphereGeometry :args="[1, 20, 16]" />
          <TresShaderMaterial
            :defines="{ EYE: 1 }"
            :vertex-shader="vertexShader"
            :fragment-shader="fragmentShader"
          />
        </TresMesh>
        <TresMesh :position="[-0.026, 0.046, 0.06]">
          <TresSphereGeometry :args="[0.024, 10, 8]" />
          <TresMeshBasicMaterial color="#ffffff" />
        </TresMesh>
        <TresMesh :position="[0.026, -0.048, 0.06]">
          <TresSphereGeometry :args="[0.009, 8, 6]" />
          <TresMeshBasicMaterial color="#e5d7ff" />
        </TresMesh>
      </TresGroup>
    </TresGroup>
    <TresMesh>
      <TresTubeGeometry :args="[smile, 12, 0.024, 8, false]" />
      <TresMeshBasicMaterial color="#352040" />
    </TresMesh>
    <TresMesh
      v-for="s in [-1, 1]"
      :key="s"
      :position="[s * 0.092, -0.069, 0.797]"
    >
      <TresSphereGeometry :args="[0.024, 8, 6]" />
      <TresMeshBasicMaterial color="#352040" />
    </TresMesh>
  </TresGroup>
</template>
