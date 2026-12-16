<script setup lang="ts">
import { currentParent } from "@/stores/session";
import { ref } from "vue";
import { Plus } from "@lucide/vue";
import { family, roles, addMember, renameMember } from "@/stores/family";
import { notify } from "@/stores/ui";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
const name = ref("");
function rename(index: number, event: Event) {
  const input = event.currentTarget;
  if (input instanceof HTMLInputElement) input.value = renameMember(index, input.value);
}
function add() {
  if (!name.value.trim()) return;
  addMember(name.value);
  name.value = "";
  notify("Familienmitglied hinzugefügt");
}
</script>
<template>
  <article>
    <h2>Meine Familie</h2>
    <div class="rows">
      <label v-for="(p, n) in family" :key="n" class="row"
        ><MemberAvatar :person="n" /><input
          :aria-label="'Name von ' + p"
          :value="p"
          maxlength="24"
          @change="rename(n, $event)"
        /><small v-if="currentParent"
          >{{ roles[n] === "parent" ? "Elternteil" : "Kind"
          }}{{ n === currentParent.person ? " · Du" : "" }}</small
        ><small v-else-if="!n">Du</small></label
      >
    </div>
    <form class="quick" @submit.prevent="add">
      <Plus /><input
        v-model="name"
        maxlength="24"
        :placeholder="currentParent ? 'Kind hinzufügen' : 'Neues Familienmitglied'"
        required
      /><button class="pill primary">Hinzufügen</button>
    </form>
  </article>
</template>
