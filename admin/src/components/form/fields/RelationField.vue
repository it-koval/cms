<script setup>
// A link to a record of another collection (field.to = its key). One record: a select with an empty choice. Several (field.multi): a list of ticks. The value is the record id (a list of ids).
import { computed, inject } from 'vue'
import Listbox from 'primevue/listbox'
import Select from 'primevue/select'
import FieldShell from '../FieldShell.vue'
import { domId, fieldEmits, fieldProps, fieldPt } from '../fieldProps.js'
import { relationLoaded, relationOptions } from '../relationOptions.js'
import { t } from '@/i18n/index.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const NBSP = String.fromCharCode(160) // an empty Select label keeps the height of a line
const formId = inject('formId', 'f')
const id = computed(() => domId(formId, props.path))
const picked = computed(() => (Array.isArray(props.modelValue) ? props.modelValue.map(String) : []))
const selected = computed(() => props.field.multi ? picked.value : props.modelValue ? [String(props.modelValue)] : [])
const options = computed(() => relationOptions(props.field.to, undefined, selected.value))
const loading = computed(() => !relationLoaded(props.field.to))
// relationOptions() gives [id, title, { unavailable }] tuples (their format is shared with the list filters); the components want objects
const toOption = (o) => ({ value: o[0], label: o[1], disabled: !!o[2]?.unavailable })
const emptyLabel = computed(() => (loading.value ? t('forms.loading') : t('forms.relation_none')))
// one record: the empty choice is a real item of the list, with the value ''
const single = computed(() => [{ value: '', label: emptyLabel.value, disabled: false }, ...options.value.map(toOption)])
const multiple = computed(() => options.value.map(toOption))
const current = computed(() => (props.modelValue === undefined || props.modelValue === null ? '' : String(props.modelValue))) // ids travel as strings, as a native select sent them
// Select leaves a chosen but unavailable (untranslated, deleted) record out of its label, and shows '' as blank: the label is looked up in the full list
const shown = computed(() => single.value.find((o) => o.value === current.value)?.label)
// a pick of the same option again is announced as a change: nothing to send then
const onPick = (v) => { if (String(v ?? '') !== current.value) emit('update:modelValue', String(v ?? '')) }
const onPicks = (v) => {
  const next = Array.isArray(v) ? v : []
  if (next.length === picked.value.length && next.every((x, i) => x === picked.value[i])) return
  emit('update:modelValue', next)
}
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :for-id="field.multi ? undefined : id" :label-id="id + '_l'" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :required="!!field.req" @revert="emit('revert')">
    <Listbox
      v-if="field.multi" :model-value="picked" :options="multiple" option-label="label" option-value="value" multiple :meta-key-selection="false" checkmark
      scroll-height="240px" :empty-message="loading ? t('forms.loading') : t('forms.relation_empty')" :invalid="!!error" :disabled="!!field.disabled" :aria-labelledby="id + '_l'" fluid
      :pt="fieldPt('listbox', id, field.help, error, !!field.req)" @update:model-value="onPicks"
    />
    <Select
      v-else :label-id="id" :aria-labelledby="id + '_l'" :options="single" option-label="label" option-value="value" option-disabled="disabled" :model-value="current" :loading="loading"
      :disabled="!!field.disabled" :invalid="!!error" :filter="single.length > 8" append-to="body" scroll-height="50vh" fluid :pt="fieldPt('select', id, field.help, error, !!field.req)" @update:model-value="onPick"
    >
      <template #value="{ placeholder }">{{ shown ?? placeholder ?? NBSP }}</template>
    </Select>
  </FieldShell>
</template>
