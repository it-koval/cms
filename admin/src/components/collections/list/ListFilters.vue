<script setup>
// The filters bar of a list. It draws whatever the schema says a field can be filtered by (field.filter = { kind, options }) — nothing about a particular collection:
//   text         a search box for one field (LIKE)                     select      one of the values                      multi       any of several values (MultiSelect)
//   toggle       «Любой / Да / Нет»                                    dateRange   «с … по …» (two DatePickers)           numberRange «от … до …»
//   relation     any of the records of another collection (its titles are loaded when the box is opened the first time)
// `filters` = [{ k, label, kind, options, field }] (listModel.filtersOf), `facets` = { key: { value: count } } (how many records have each value, whole collection) shown beside the options.
// v-model:filter is the object that goes to the server: { status:'published', date:{ from, to }, tags:['a','b'] }; a cleared control removes its key.
// The controls are PrimeVue (SPEC 4.7, 2.2). Select of PrimeVue turns '' into «nothing chosen»: the option «Любой» (value '') is shown through the #value slot, which reads OUR model.
// Select and MultiSelect announce a pick of the same value again: nothing is emitted then.
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import InputText from 'primevue/inputtext'
import MultiSelect from 'primevue/multiselect'
import Select from 'primevue/select'
import { loadRelationOptions, peekRelationOptions, relationState, retryRelationOptions } from '@/components/form/relationOptions.js'
import { fromDate, toDate } from '@/components/form/fields/dateAdapter.js'
import { isSet } from './listModel.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  filters: { type: Array, required: true },
  filter: { type: Object, required: true },
  facets: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:filter'])

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const set = (k, v) => {
  if (same(isSet(v) ? v : undefined, props.filter[k])) return // the same value again (Select announces it): nothing changes
  const next = { ...props.filter }
  if (isSet(v)) next[k] = v
  else delete next[k]
  emit('update:filter', next)
}
const setEdge = (k, edge, v) => {
  const cur = { from: '', to: '', ...(props.filter[k] || {}) }
  cur[edge] = v
  set(k, cur)
}
const optionsOf = (f) => {
  if (f.options && f.options.length) return f.options
  return Object.keys(props.facets[f.k] || {}).map((v) => [v, v]) // a text field made a select: its values are what the records have
}
const countOf = (f, value) => {
  const n = props.facets[f.k] && props.facets[f.k][value]
  return n == null ? '' : ` (${n})`
}
const selectOptions = (f) => [{ value: '', label: t('collections.lf_any') }, ...optionsOf(f).map((o) => ({ value: String(o[0]), label: `${o[1]}${countOf(f, o[0])}` }))]
const TOGGLE = () => [{ value: '', label: t('collections.lf_any') }, { value: '1', label: t('collections.lf_yes') }, { value: '0', label: t('collections.lf_no') }]
const labelOf = (opts, v) => opts.find((o) => o.value === v)?.label
const toggleValue = (k) => (props.filter[k] === '1' ? '1' : props.filter[k] === '0' ? '0' : '')
const selectValue = (k) => (props.filter[k] == null ? '' : String(props.filter[k]))

/* multi and relation: the options are the values of the schema or the records of the other collection (peek: from the cache only, nothing is requested before the first opening) */
const multiOptions = (f) => (f.kind === 'relation'
  ? peekRelationOptions(f.field && f.field.to).map((o) => ({ value: String(o[0]), label: o[1], count: '' }))
  : optionsOf(f).map((o) => ({ value: String(o[0]), label: o[1], count: countOf(f, o[0]).replace(/[() ]/g, '') })))
const relTo = (f) => f.field && f.field.to
const relBusy = (f) => f.kind === 'relation' && relationState(relTo(f)).busy
const relError = (f) => f.kind === 'relation' && relationState(relTo(f)).error
const onBeforeShow = (f) => { if (f.kind === 'relation') loadRelationOptions(relTo(f)) }
const multiValue = (f) => (props.filter[f.k] || []).map(String)
const setMulti = (f, v) => set(f.k, (v || []).map(String))

/* dateRange: the filter keeps 'YYYY-MM-DD' strings, DatePicker works with Dates (dateAdapter.js: local noon, never toISOString) */
const edgeDate = (k, edge) => toDate((props.filter[k] || {})[edge] || '')
const setDate = (k, edge, d) => setEdge(k, edge, fromDate(d))
const edgeNumber = (k, edge) => { const v = (props.filter[k] || {})[edge]; return v == null ? '' : String(v) }
</script>

<template>
  <div class="lf" role="group" :aria-label="t('collections.lf_group')">
    <div v-for="f in filters" :key="f.k" :class="['lf-i', 'k-' + f.kind]">
      <span :id="'lf-l-' + f.k" class="lf-l">{{ f.label }}</span>

      <InputText
        v-if="f.kind === 'text'" type="search" :aria-labelledby="'lf-l-' + f.k" :model-value="filter[f.k] || ''" :placeholder="t('collections.lf_contains')" autocomplete="off"
        @update:model-value="set(f.k, $event)"
      />

      <Select
        v-else-if="f.kind === 'select'" :label-id="'lf-' + f.k" :aria-labelledby="'lf-l-' + f.k" :options="selectOptions(f)" option-label="label" option-value="value" :model-value="selectValue(f.k)"
        append-to="body" @update:model-value="(v) => set(f.k, v ?? '')"
      >
        <template #value>{{ labelOf(selectOptions(f), selectValue(f.k)) ?? t('collections.lf_any') }}</template>
      </Select>

      <Select
        v-else-if="f.kind === 'toggle'" :label-id="'lf-' + f.k" :aria-labelledby="'lf-l-' + f.k" :options="TOGGLE()" option-label="label" option-value="value" :model-value="toggleValue(f.k)"
        append-to="body" @update:model-value="(v) => set(f.k, v ?? '')"
      >
        <template #value>{{ labelOf(TOGGLE(), toggleValue(f.k)) }}</template>
      </Select>

      <span v-else-if="f.kind === 'dateRange'" class="lf-r" role="group" :aria-labelledby="'lf-l-' + f.k">
        <label class="sr" :for="'lf-from-' + f.k">{{ t('collections.lf_from_date') }}</label>
        <DatePicker :input-id="'lf-from-' + f.k" :model-value="edgeDate(f.k, 'from')" date-format="yy-mm-dd" manual-input show-button-bar append-to="body" @update:model-value="setDate(f.k, 'from', $event)" />
        <i aria-hidden="true">—</i>
        <label class="sr" :for="'lf-to-' + f.k">{{ t('collections.lf_to_date') }}</label>
        <DatePicker :input-id="'lf-to-' + f.k" :model-value="edgeDate(f.k, 'to')" date-format="yy-mm-dd" manual-input show-button-bar append-to="body" @update:model-value="setDate(f.k, 'to', $event)" />
      </span>

      <span v-else-if="f.kind === 'numberRange'" class="lf-r" role="group" :aria-labelledby="'lf-l-' + f.k">
        <InputText type="number" inputmode="numeric" :placeholder="t('collections.lf_from_ph')" :aria-label="t('collections.lf_from')" :model-value="edgeNumber(f.k, 'from')" @update:model-value="setEdge(f.k, 'from', $event)" />
        <i aria-hidden="true">—</i>
        <InputText type="number" inputmode="numeric" :placeholder="t('collections.lf_to_ph')" :aria-label="t('collections.lf_to')" :model-value="edgeNumber(f.k, 'to')" @update:model-value="setEdge(f.k, 'to', $event)" />
      </span>

      <MultiSelect
        v-else :input-id="'lf-' + f.k" :aria-labelledby="'lf-l-' + f.k" :options="multiOptions(f)" option-label="label" option-value="value" :model-value="multiValue(f)" display="comma"
        :max-selected-labels="1" :selected-items-label="t('collections.lf_selected', { count: '{0}' })" :placeholder="t('collections.lf_any_multi')" :show-toggle-all="false" :loading="relBusy(f)"
        append-to="body" @before-show="onBeforeShow(f)" @update:model-value="setMulti(f, $event)"
      >
        <template #option="{ option }">
          <span class="lf-o">{{ option.label }}</span><small v-if="option.count" class="lf-n">{{ option.count }}</small>
        </template>
        <template #empty>
          <template v-if="relError(f)">
            <span class="lf-none">{{ t('collections.lf_failed') }}</span>
            <Button variant="text" size="small" :label="t('collections.lf_retry')" @click="retryRelationOptions(relTo(f))" />
          </template>
          <span v-else class="lf-none">{{ f.kind === 'relation' && relBusy(f) ? t('collections.lf_loading') : t('collections.lf_nothing') }}</span>
        </template>
        <template #footer>
          <Button v-if="multiValue(f).length" class="lf-clear" variant="text" size="small" :label="t('collections.lf_clear')" @click="set(f.k, [])" />
        </template>
      </MultiSelect>
    </div>
  </div>
</template>

<style scoped>
.lf { display: flex; flex-wrap: wrap; gap: 10px 12px; align-items: flex-end; }
.lf-i { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.lf-l { font-size: var(--t-xs); font-weight: 580; color: var(--ink-2); line-height: 1.2; }
.lf-i.k-text .p-inputtext { width: 180px; }
.lf-i.k-select .p-select, .lf-i.k-toggle .p-select, .lf-i .p-multiselect { width: auto; min-width: 150px; max-width: 220px; }
.lf-r { display: inline-flex; align-items: center; gap: 6px; }
.lf-r i { font-style: normal; color: var(--ink-3); }
.lf-r .p-datepicker { width: 138px; }
.lf-r .p-inputtext[type=number] { width: 84px; }
.lf-o { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lf-n { color: var(--ink-3); font-variant-numeric: tabular-nums; margin-left: 8px; }
.lf-none { display: block; padding: 8px 12px; font-size: var(--t-sm); color: var(--ink-2); }
.lf-clear { margin: 4px 0 2px 4px; }
@media (max-width: 767px) {
  .lf { flex-direction: column; align-items: stretch; flex-wrap: nowrap; gap: 14px; }
  .lf-i.k-text .p-inputtext, .lf-i .p-select, .lf-i .p-multiselect { width: 100%; max-width: none; }
  .lf-r { display: flex; }
  .lf-r .p-datepicker, .lf-r .p-inputtext[type=number] { width: auto; flex: 1; min-width: 0; }
  .lf-l { font-size: var(--t-sm); }
}
</style>
