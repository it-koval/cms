<script setup>
// P5a: MatrixView replica. Dynamic columns, fields in the column header, frozen first column with role=rowheader, inert, changed-cell class.
import { computed, ref } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import InputText from 'primevue/inputtext'
import ToggleSwitch from 'primevue/toggleswitch'
import Button from 'primevue/button'

const props = defineProps({ colCount: { type: Number, default: 6 }, inert: { type: Boolean, default: false } })

const cols = ref([])
const rows = ref([
  { _id: 'r1', label: 'Row one' },
  { _id: 'r2', label: 'Row two' },
  { _id: 'r3', label: 'Row three' },
])
const changed = ref({})
const seed = () => {
  cols.value = Array.from({ length: props.colCount }, (_, i) => ({ _id: `c${i + 1}`, name: `Column ${i + 1}`, note: '', price: 10 * (i + 1), cells: { r1: false, r2: true, r3: false } }))
}
seed()

const gridRows = computed(() => [
  { key: 'price' },
  { key: 'group' },
  ...rows.value.map((r) => ({ key: r._id, row: r })),
  ...(rows.value.length ? [] : [{ key: 'none' }]),
])

function addCol() {
  const n = cols.value.length + 1
  cols.value.push({ _id: `c${n}`, name: `Column ${n}`, note: '', price: 0, cells: {} })
  setTimeout(() => {
    document.getElementById(`mx-tn-c${n}`)?.scrollIntoView?.({ inline: 'center' })
  }, 0)
}
function delCol(id) { cols.value = cols.value.filter((c) => c._id !== id) }
function move(i, d) {
  const j = i + d
  if (j < 0 || j >= cols.value.length) return
  const a = cols.value.slice();[a[i], a[j]] = [a[j], a[i]]
  cols.value = a
}
function setCell(c, rid, v) {
  c.cells[rid] = v
  changed.value[`${c._id}:${rid}`] = true
}
function revert() { changed.value = {} }
defineExpose({ cols, rows, changed, addCol, delCol, revert })
</script>

<template>
  <div class="mxp">
    <div class="mxp-bar">
      <Button label="Add column" size="small" data-testid="add-col" @click="addCol" />
      <Button label="Revert" size="small" severity="secondary" data-testid="revert" @click="revert" />
    </div>
    <DataTable
      :value="gridRows"
      data-key="key"
      scrollable
      scroll-height="flex"
      :inert="inert"
      aria-label="Matrix prototype"
      :table-style="{ 'min-width': `${160 + cols.length * 150 + 120}px` }"
      class="mxp-table"
    >
      <Column frozen field="label" header="" :pt="{ bodyCell: { role: 'rowheader' }, headerCell: { role: 'columnheader' } }" style="min-width: 120px">
        <template #header><span class="mxp-corner">Row</span></template>
        <template #body="{ data }">
          <b v-if="data.key === 'group'" class="mxp-group">Group label</b>
          <span v-else-if="data.key === 'price'">Price</span>
          <span v-else-if="data.key === 'none'">No rows</span>
          <span v-else>{{ data.row.label }}</span>
        </template>
      </Column>
      <Column v-for="c in cols" :key="c._id" style="min-width: 150px">
        <template #header>
          <div class="mxp-head">
            <InputText :id="`mx-tn-${c._id}`" v-model="c.name" size="small" :aria-label="`Name of ${c._id}`" />
            <InputText :id="`mx-tp-${c._id}`" v-model="c.note" size="small" :aria-label="`Note of ${c._id}`" placeholder="note" />
            <Button icon="pi pi-trash" variant="text" size="small" severity="danger" :aria-label="`Delete ${c._id}`" @click="delCol(c._id)" />
          </div>
        </template>
        <template #body="{ data }">
          <span v-if="data.key === 'group' || data.key === 'none'" />
          <InputText v-else-if="data.key === 'price'" :id="`mx-p-${c._id}`" v-model.number="c.price" type="number" size="small" :aria-label="`Price of ${c._id}`" />
          <div v-else :class="['mxp-cell', { chg: changed[`${c._id}:${data.key}`] }]" :data-chg="!!changed[`${c._id}:${data.key}`]">
            <ToggleSwitch :input-id="`mx-c-${c._id}-${data.key}`" :model-value="!!c.cells[data.key]" @update:model-value="(v) => setCell(c, data.key, v)" />
          </div>
        </template>
      </Column>
      <Column header="Order" style="min-width: 120px">
        <template #body="{ data, index }">
          <span v-if="data.key === 'price'" class="mxp-order">
            <Button icon="pi pi-arrow-up" variant="text" size="small" aria-label="Up" @click="move(index, -1)" />
            <Button icon="pi pi-arrow-down" variant="text" size="small" aria-label="Down" @click="move(index, 1)" />
          </span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<style scoped>
.mxp-bar { display: flex; gap: 8px; margin-bottom: 8px; }
.mxp-head { display: flex; flex-direction: column; gap: 4px; }
.mxp-cell.chg { background: #fff3cd; }
.mxp-table { max-width: 100%; }
</style>
