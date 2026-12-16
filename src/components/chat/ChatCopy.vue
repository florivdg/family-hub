<script setup>
import { Check, Copy } from "@lucide/vue";
import { onScopeDispose, ref } from "vue";
import { copyMessage } from "@/stores/chat";
import { notify } from "@/stores/ui";
const props = defineProps({ message: { type: Object, required: true } });
const copied = ref(false);
let timer;
async function copy() {
  if (!(await copyMessage(props.message.body))) {
    notify("Kopieren nicht möglich. Bitte den Text markieren und kopieren.");
    return;
  }
  clearTimeout(timer);
  copied.value = true;
  timer = setTimeout(() => (copied.value = false), 2200);
}
onScopeDispose(() => clearTimeout(timer));
</script>
<template>
  <button
    type="button"
    class="chat-copy"
    :aria-label="
      copied ? 'Kopiert' : message.mine ? 'Nachricht kopieren' : 'Antwort kopieren'
    "
    @click="copy"
  >
    <Check v-if="copied" aria-hidden="true" /><Copy v-else aria-hidden="true" />
    <span role="status">{{ copied ? "Kopiert" : "Kopieren" }}</span>
  </button>
</template>
