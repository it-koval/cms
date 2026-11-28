<script setup>
// P5c: AdaptiveTable (I12) replica: phone -> DataView list with cards, else DataTable. One markup in DOM.
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import DataView from 'primevue/dataview'

defineProps({ phone: { type: Boolean, default: false }, items: { type: Array, default: () => [] } })
</script>

<template>
  <DataView v-if="phone" :value="items" layout="list" data-key="id">
    <template #list="{ items: list }">
      <ul class="at-list" role="list">
        <li v-for="(it, i) in list" :key="it.id" class="at-card">
          <slot name="card" :data="it" :index="i"><b>{{ it.title }}</b> <span>{{ it.status }}</span></slot>
        </li>
      </ul>
    </template>
    <template #empty><p class="at-empty">Nothing here</p></template>
  </DataView>
  <DataTable v-else :value="items" data-key="id">
    <Column field="title" header="Title" :pt="{ bodyCell: { role: 'rowheader' } }" />
    <Column field="status" header="Status" />
    <template #empty><p class="at-empty">Nothing here</p></template>
  </DataTable>
</template>

<style scoped>
.at-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.at-card { border: 1px solid #ccc; border-radius: 6px; padding: 8px 12px; display: flex; justify-content: space-between; }
</style>
