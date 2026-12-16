<script setup>
import PipBody from "./PipBody.vue";
import { shallowRef, watch } from "vue";
import { useLoop } from "@tresjs/core";
import { QuadraticBezierCurve3, Vector3, MathUtils } from "three";
import { vertexShader, fragmentShader } from "./velvet";

const props = defineProps({
  gaze: { type: Object, required: true },
  active: Boolean,
  reaction: Number,
});
const emit = defineEmits(["ready"]);
const pet = shallowRef(),
  body = shallowRef(),
  grin = shallowRef(),
  sprout = shallowRef(),
  eyes = shallowRef();
const crescent = new QuadraticBezierCurve3(
  new Vector3(-0.09, -0.02, 0),
  new Vector3(0, 0.13, 0.012),
  new Vector3(0.09, -0.02, 0),
);
const smile = new QuadraticBezierCurve3(
  new Vector3(-0.092, -0.069, 0.797),
  new Vector3(0, -0.209, 0.806),
  new Vector3(0.092, -0.069, 0.797),
);
const leaf = { LEAF: 1 };
let first = true;
const { onBeforeRender, onRender, stop, start } = useLoop();
watch(
  () => props.active,
  (active) => {
    // Let onRender stop the loop after one final, open-eyed frame.
    if (active) start();
  },
);
onRender(() => {
  if (first) {
    first = false;
    emit("ready");
  }
  if (!props.active) stop();
});
let t = 0;
let cheering = props.reaction ? 0 : Infinity;
watch(
  () => props.reaction,
  () => {
    cheering = 0;
  },
);

function express(delta) {
  cheering = props.active ? cheering + delta : Infinity;
  const lift = cheering < 1.15 ? Math.sin((Math.PI * cheering) / 1.15) : 0;
  const wiggle = lift ? Math.sin(cheering * 16) * lift : 0;
  body.value.wave(lift, wiggle * 0.34);
  grin.value.visible = lift > 0.58;
  eyes.value.visible = !grin.value.visible;
  pet.value.rotation.z += 0.12 * wiggle;
  pet.value.scale.y += 0.045 * wiggle;
  pet.value.scale.x = 1 - 0.035 * wiggle;
  sprout.value.rotation.z -= 0.26 * wiggle;
}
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
  const blink = props.active ? Math.abs((t % 4.6) - 3.1) : 1;
  eyes.value.scale.y = 0.075 + 0.925 * MathUtils.smoothstep(blink, 0.014, 0.107);
  if (props.reaction) express(delta);
});
</script>
<template>
  <TresGroup ref="pet" :position="[0, -0.14, 0]">
    <PipBody ref="body" />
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
    <TresGroup ref="grin" :visible="false">
      <TresMesh
        v-for="s in [-1, 1]"
        :key="s"
        :position="[s * 0.31, 0.055, 0.78]"
        :rotation="[0, s * 0.26, 0]"
      >
        <TresTubeGeometry :args="[crescent, 10, 0.031, 8, false]" />
        <TresMeshBasicMaterial color="#271633" />
      </TresMesh>
    </TresGroup>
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
    <TresMesh v-for="s in [-1, 1]" :key="s" :position="[s * 0.092, -0.069, 0.797]">
      <TresSphereGeometry :args="[0.024, 8, 6]" />
      <TresMeshBasicMaterial color="#352040" />
    </TresMesh>
  </TresGroup>
</template>
