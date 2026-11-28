<script setup>
// The top queries of the week of «Яндекс Вебмастер»: a small DataTable (three narrow columns, the same table on a phone). Loaded on demand by YandexWebmasterCard.
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import { num } from './yandexWebmaster.js'
import { t } from '@/i18n/index.js'

defineProps({ rows: { type: Array, required: true } })
</script>

<template>
  <DataTable class="ym-q" :value="rows" data-key="text" size="small" :aria-label="t('ui.ym_queries')">
    <Column field="text" :header="t('ui.ym_col_query')" body-class="q" />
    <Column field="shows" :header="t('ui.ym_col_shows')" header-class="r" body-class="r num"><template #body="{ data }">{{ num(data.shows) }}</template></Column>
    <Column field="clicks" :header="t('ui.ym_col_clicks')" header-class="r" body-class="r num"><template #body="{ data }">{{ num(data.clicks) }}</template></Column>
  </DataTable>
</template>

<style scoped>
.ym-q :deep(th.r),.ym-q :deep(td.r){text-align:right;white-space:nowrap}
.ym-q :deep(th.r .p-datatable-column-header-content){justify-content:flex-end}
.ym-q :deep(td.q){overflow-wrap:anywhere}
</style>
