<script setup>
import { currentParent } from "@/stores/session";
import { ref } from "vue";
import { Plus } from "@lucide/vue";
import { family, roles, addMember, renameMember } from "@/stores/family";
import { notify } from "@/stores/ui";
import MemberAvatar from "@/components/family/MemberAvatar.vue";
const name = ref("");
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
          @change="$event.target.value = renameMember(n, $event.target.value)"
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
        :placeholder="
          currentParent ? 'Kind hinzufügen' : 'Neues Familienmitglied'
        "
        required
      /><button class="pill primary">Hinzufügen</button>
    </form>
  </article>
</template>
