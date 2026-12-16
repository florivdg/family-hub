<script setup>
import { Download } from "@lucide/vue";
import { fileKind, fileSize } from "@/stores/chat";
import ChatProposal from "./ChatProposal.vue";
import DemoAnswer from "./DemoAnswer.vue";
defineProps({ message: Object, day: String, deciding: Boolean });
defineEmits(["decide"]);
</script>
<template>
  <div class="message">
    <p
      v-if="message.body || message.mine"
      :class="{
        mine: message.mine,
        failed: message.status === 'error',
        sending: message.mine && message.status === 'pending',
      }"
    >
      <span v-if="message.status === 'error' && !message.mine" class="sr-only"
        >Fehler:
      </span>
      {{ message.body }}
    </p>
    <ul v-if="message.files?.length" class="files" aria-label="Dokumente">
      <li v-for="file in message.files" :key="file.url">
        <a :href="file.url" :download="file.name" class="file">
          <span class="file-kind" aria-hidden="true">{{
            fileKind(file.name)
          }}</span>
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
  </div>
</template>
