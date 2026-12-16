<script setup>
import { computed } from "vue";
import { useQuery } from "@pinia/colada";

const usage = useQuery({
  key: ["pip-usage"],
  query: async () => {
    const res = await fetch("/api/usage");
    if (!res.ok) throw new Error();
    return res.json();
  },
});
const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});
const count = new Intl.NumberFormat("de-DE");
const percent = new Intl.NumberFormat("de-DE", {
  style: "percent",
  maximumFractionDigits: 0,
});
const monthName = computed(() => {
  const m = usage.data.value?.month;
  if (!m) return "";
  return new Date(m + "-01T12:00:00").toLocaleDateString("de-DE", {
    month: "long",
    year: "numeric",
  });
});
const used = computed(() => {
  const u = usage.data.value;
  if (!u || !u.budget) return 1;
  return Math.min(1, (u.spent + u.pending) / u.budget);
});
</script>
<template>
  <article class="auth-panel">
    <h2>Pip-Nutzung</h2>
    <div class="auth-step">
      <p v-if="usage.isLoading.value" class="auth-muted">Wird geladen …</p>
      <button v-else-if="usage.error.value" @click="usage.refetch()">
        Nutzung konnte nicht geladen werden. Erneut versuchen
      </button>
      <template v-else-if="usage.data.value">
        <p>
          {{ monthName }}: etwa
          <strong>{{ money.format(usage.data.value.spent) }}</strong>
          von {{ money.format(usage.data.value.budget) }}
        </p>
        <meter
          min="0"
          max="1"
          :value="used"
          high="0.8"
          aria-label="Anteil des Monatsbudgets"
        />
        <p v-if="usage.data.value.exhausted" class="auth-muted">
          Das Budget ist aufgebraucht. Pip antwortet erst im nächsten Monat wieder oder
          nach einer Erhöhung des Budgets.
        </p>
        <ul class="auth-list">
          <li>
            Anfragen: {{ count.format(usage.data.value.calls) }}, davon Dokumente:
            {{ count.format(usage.data.value.documentCalls) }}
          </li>
          <li>
            Eingabe-Token: {{ count.format(usage.data.value.tokens.input) }},
            Ausgabe-Token: {{ count.format(usage.data.value.tokens.output) }}
          </li>
          <li>
            Aus dem Cache gelesen:
            {{ count.format(usage.data.value.tokens.cacheRead) }} Token ({{
              percent.format(usage.data.value.cacheHitRate)
            }}), in den Cache geschrieben:
            {{ count.format(usage.data.value.tokens.cacheWrite) }}
          </li>
        </ul>
        <p class="auth-muted">
          Schätzung für die ganze Familie. Laufende Anfragen können das Budget
          überschreiten. Kosten für die Ausführung von Code sind nicht enthalten.
        </p>
      </template>
    </div>
  </article>
</template>

<style scoped>
meter {
  width: 100%;
  height: 0.75rem;
}
</style>
