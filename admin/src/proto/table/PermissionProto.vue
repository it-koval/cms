<script setup>
// P5b: PermissionMatrix replica. rowGroupMode=subheader + expansion row (scope) next to a checkbox grid.
import { ref } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Checkbox from 'primevue/checkbox'
import RadioButton from 'primevue/radiobutton'

const actions = [{ key: 'view', label: 'View' }, { key: 'edit', label: 'Edit' }, { key: 'publish', label: 'Publish' }, { key: 'delete', label: 'Delete' }]
const areas = [
  { key: 'pages', group: 'Content', label: 'Pages', hint: 'Site pages', actions: ['view', 'edit', 'publish', 'delete'], scope: 'templates' },
  { key: 'media', group: 'Content', label: 'Media', hint: '', actions: ['view', 'edit', 'delete'] },
  { key: 'users', group: 'System', label: 'Users', hint: 'Accounts', actions: ['view', 'edit'] },
  { key: 'logs', group: 'System', label: 'Logs', hint: '', actions: ['view'] },
]
const perms = ref({ pages: ['view'], media: [], users: [], logs: ['view'] })
const expandedRows = ref({ pages: true })
const scoped = ref(false)

const has = (a, k) => perms.value[a.key].includes(k)
function toggle(a, k, v) {
  const s = new Set(perms.value[a.key])
  if (v) s.add(k); else s.delete(k)
  perms.value[a.key] = [...s]
}
defineExpose({ perms, expandedRows, scoped })
</script>

<template>
  <DataTable
    :value="areas"
    data-key="key"
    row-group-mode="subheader"
    group-rows-by="group"
    v-model:expanded-rows="expandedRows"
    aria-label="Permission matrix prototype"
    :pt="{ rowGroupHeaderCell: { colspan: actions.length + 1 } }"
    class="pmp-table"
  >
    <template #groupheader="{ data }"><strong class="pmp-g">{{ data.group }}</strong></template>
    <Column header="Area" :pt="{ bodyCell: { role: 'rowheader' } }">
      <template #body="{ data }">
        <div class="pmp-nm">{{ data.label }}</div>
        <div v-if="data.hint" class="pmp-hint">{{ data.hint }}</div>
      </template>
    </Column>
    <Column v-for="c in actions" :key="c.key" :header="c.label">
      <template #body="{ data }">
        <Checkbox
          v-if="data.actions.includes(c.key)"
          binary
          :input-id="`pm-${data.key}-${c.key}`"
          :aria-label="`${c.label} ${data.label}`"
          :model-value="has(data, c.key)"
          @update:model-value="(v) => toggle(data, c.key, v)"
        />
        <span v-else aria-hidden="true">-</span>
      </template>
    </Column>
    <template #expansion="{ data }">
      <fieldset v-if="data.scope" class="pmp-sc">
        <legend>Scope</legend>
        <label><RadioButton v-model="scoped" :value="false" name="pm-scope" /> All templates</label>
        <label><RadioButton v-model="scoped" :value="true" name="pm-scope" /> Some templates</label>
      </fieldset>
    </template>
  </DataTable>
</template>
