<script setup>
// text input; field.inputType may be 'date' | 'datetime-local' | 'url' | 'tel' | 'email'; field.max shows «n / max»; field.disabled locks it
// 'date' is a DatePicker: the model stays the string «YYYY-MM-DD» (dateAdapter.js); 'datetime-local' stays a plain input with its string, seconds included.
import { computed, inject } from 'vue'
import InputText from 'primevue/inputtext'
import DatePicker from 'primevue/datepicker'
import FieldShell from '../FieldShell.vue'
import { domId, fieldAria, fieldEmits, fieldProps, fieldPt, fieldRequired } from '../fieldProps.js'
import { fromDate, toDate } from './dateAdapter.js'
import { budgetLength } from '@/utils/fields.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const formId = inject('formId', 'f')
const readonly = inject('formReadonly', null)
const id = computed(() => domId(formId, props.path))
const budget = computed(() => (props.field.max ? { n: budgetLength(props.field, props.modelValue), max: props.field.max } : null))
const isDate = computed(() => props.field.inputType === 'date')
// a stored value that is not a day (an old ISO date-time) shows an empty picker and stays as it is until the person picks a day
const day = computed(() => toDate(props.modelValue))
function onDate(v) {
  const next = fromDate(v)
  if (next === String(props.modelValue ?? '')) return // the same day picked again: nothing changed
  emit('update:modelValue', next)
}
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :for-id="id" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :budget="budget" :required="!!field.req" @revert="emit('revert')">
    <DatePicker
      v-if="isDate" :input-id="id" :model-value="day" date-format="yy-mm-dd" :disabled="!!field.disabled || !!(readonly && readonly.value)" :invalid="!!error"
      fluid manual-input show-button-bar show-icon icon-display="input" append-to="body" :pt="fieldPt('datepicker', id, field.help, error, !!field.req)" @update:model-value="onDate"
    />
    <InputText
      v-else :id="id" :type="field.inputType || 'text'" :model-value="modelValue ?? ''" :disabled="!!field.disabled" autocomplete="off" :invalid="!!error"
      v-bind="{ ...fieldAria(id, field.help, error), ...fieldRequired(field.req) }" data-focus-target fluid @update:model-value="emit('update:modelValue', $event)"
    />
  </FieldShell>
</template>
