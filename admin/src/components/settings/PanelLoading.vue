<script setup>
// The loading placeholder of a settings panel: the Skeleton rows in a busy container, inside a card (the busy container `.itk-sk` of prime.css).
import Card from 'primevue/card'
import Skeleton from 'primevue/skeleton'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import { t } from '@/i18n/index.js'

defineProps({ rows: { type: Number, default: 5 } })
</script>

<template>
  <Card class="st-card">
    <template #content>
      <div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(rows)" :key="r.key" :width="r.width" :height="r.height" /></div>
    </template>
  </Card>
</template>
