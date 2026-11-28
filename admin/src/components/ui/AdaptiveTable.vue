<script setup>
// A table that becomes a list of cards on a phone (SPEC 4.4.3, Т8): PrimeVue DataTable from 768 px, DataView with one card per row on `vp.phone`. Only one of them is in the DOM.
//   <AdaptiveTable :value="rows" data-key="id" row-class="..." @row-click="open">
//     <Column field="name" :header="..." />                        default slot: the columns (desktop)
//     <template #card="{ data, index }"> link/Button to open the row, Checkbox, ActionMenu </template>   the card (phone)
//     <template #empty> ... </template>                            both branches
//   </AdaptiveTable>
// `value` and `dataKey` are required. Every other attribute and event (row-click, sort, rowClass, loading, ...) goes to the DataTable; `class` and `style` also land on the phone list.
// The card is yours: it must offer opening the row, the selection if there are bulk actions, and the actions of the row (ActionMenu). Style the card scoped in the screen.
import DataTable from 'primevue/datatable'
import DataView from 'primevue/dataview'
import { vp } from '@/utils/viewport.js'

defineOptions({ inheritAttrs: false })
defineProps({
  value: { type: Array, default: () => [] },
  dataKey: { type: String, required: true },
})
</script>

<template>
  <DataView v-if="vp.phone" :value="value" :data-key="dataKey" layout="list" class="at-root" :class="$attrs.class" :style="$attrs.style">
    <template #list="{ items }">
      <ul class="at-list" role="list">
        <li v-for="(data, index) in items" :key="data[dataKey]" class="at-card">
          <slot name="card" :data="data" :index="index" />
        </li>
      </ul>
    </template>
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
  </DataView>
  <DataTable v-else v-bind="$attrs" :value="value" :data-key="dataKey">
    <slot />
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
  </DataTable>
</template>

<style scoped>
.at-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.at-card{border:1px solid var(--hair);border-radius:var(--r);background:var(--sheet);padding:10px 12px}
</style>
