<script setup>
// field.opts = [[value, label], ...]; field.disabled locks it
// Values travel as strings, as a native select sent them. An option with the value '' shows its own label through the #value slot, which reads OUR model:
// Select of PrimeVue turns '' into "nothing chosen" and would show a blank (SPEC 13.6 П4, variant A).
import { computed, inject } from 'vue'
import Select from 'primevue/select'
import FieldShell from '../FieldShell.vue'
import { domId, fieldEmits, fieldProps, fieldPt } from '../fieldProps.js'
import { asText, labelOf, NBSP, pickHandler } from '@/utils/selectValue.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const formId = inject('formId', 'f')
const id = computed(() => domId(formId, props.path))
const opts = computed(() => (props.field.opts || []).map(([value, label]) => ({ value: String(value), label })))
const current = computed(() => asText(props.modelValue))
const shown = computed(() => labelOf(opts.value, current.value))
const onPick = pickHandler(() => current.value, emit) // a pick of the SAME option again sends nothing
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :for-id="id" :label-id="id + '_l'" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :required="!!field.req" @revert="emit('revert')">
    <Select
      :label-id="id" :aria-labelledby="id + '_l'" :options="opts" option-label="label" option-value="value" :model-value="current" :disabled="!!field.disabled" :invalid="!!error"
      :filter="opts.length > 8" append-to="body" scroll-height="50vh" fluid :pt="fieldPt('select', id, field.help, error, !!field.req)" @update:model-value="onPick"
    >
      <template #value="{ placeholder }">{{ shown ?? placeholder ?? NBSP }}</template>
    </Select>
  </FieldShell>
</template>
