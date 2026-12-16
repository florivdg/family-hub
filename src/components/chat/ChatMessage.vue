<script setup>
import { Download } from "@lucide/vue";
import { computed } from "vue";
import { fileKind, fileSize } from "@/stores/chat";
import ChatCopy from "./ChatCopy.vue";
import ChatProposal from "./ChatProposal.vue";
import DemoAnswer from "./DemoAnswer.vue";
import { renderReply } from "./markdown";
const props = defineProps({
  message: { type: Object, required: true },
  day: String,
  deciding: Boolean,
});
defineEmits(["decide"]);
const reply = computed(() => renderReply(props.message.body));
</script>
<template>
  <div class="message" :class="{ outgoing: message.mine }">
    <p
      v-if="message.mine"
      class="mine"
      :class="{ sending: message.status === 'pending' }"
    >
      {{ message.body }}
    </p>
    <p v-else-if="message.status === 'error'" class="failed">
      <span class="sr-only">Fehler: </span>{{ message.body }}
    </p>
    <div v-else-if="message.body" class="pip-reply" v-html="reply" />
    <ul v-if="message.files?.length" class="files" aria-label="Dokumente">
      <li v-for="file in message.files" :key="file.url">
        <a :href="file.url" :download="file.name" class="file">
          <span class="file-kind" aria-hidden="true">{{ fileKind(file.name) }}</span>
          <span class="file-name">{{ file.name }}</span>
          <small>{{ fileSize(file.size) }}</small>
          <Download aria-hidden="true" />
          <span class="sr-only">herunterladen</span>
        </a>
      </li>
    </ul>
    <ChatProposal
      v-if="message.proposal"
      :proposal="message.proposal"
      :day="day"
      :deciding="deciding"
      @decide="$emit('decide', $event)"
    />
    <DemoAnswer v-if="message.to" :answer="message" />
    <ChatCopy v-if="message.body && message.status !== 'pending'" :message="message" />
  </div>
</template>
