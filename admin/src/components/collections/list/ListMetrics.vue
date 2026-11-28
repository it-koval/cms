<script setup>
// The numbers above a list: [{ label, kind, value }] from the server (Metric::count / Metric::sum of the resource). Quiet tiles, one line; nothing is drawn without metrics.
import Card from 'primevue/card'
import { nf } from '@/utils/format.js'
import { t } from '@/i18n/index.js'

defineProps({ metrics: { type: Array, default: () => [] } })
</script>

<template>
  <div v-if="metrics.length" class="lm" role="list" :aria-label="t('collections.lm_label')">
    <Card v-for="(m, i) in metrics" :key="i" class="lm-i" role="listitem">
      <template #content>
        <span class="lm-l">{{ m.label }}</span>
        <b class="lm-v num">{{ nf(m.value) }}</b>
      </template>
    </Card>
  </div>
</template>

<style scoped>
.lm { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 14px; }
.lm-i { min-width: 120px; }
.lm-i :deep(.p-card-body) { padding: 9px 14px 10px; }
.lm-l { display: block; font-size: var(--t-xs); font-weight: 580; color: var(--ink-2); line-height: 1.3; }
.lm-v { display: block; margin: 2px 0 0; font-weight: 650; font-size: var(--t-lg); letter-spacing: -.01em; line-height: 1.2; }
@media (max-width: 767px) {
  .lm { flex-wrap: nowrap; overflow-x: auto; margin: 0 -16px 14px; padding: 2px 16px 4px; scroll-snap-type: x proximity; scrollbar-width: none; }
  .lm-i { flex: none; min-width: 130px; scroll-snap-align: start; }
}
</style>
