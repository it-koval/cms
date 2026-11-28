<script setup>
// A number. InputText type="number", not InputNumber: InputNumber writes the model only on blur and Tab, and the wire value must follow every keystroke (SPEC Т10 п. 1).
import { computed, inject } from 'vue'
import InputText from 'primevue/inputtext'
import FieldShell from '../FieldShell.vue'
import { domId, fieldAria, fieldEmits, fieldProps, fieldRequired } from '../fieldProps.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const formId = inject('formId', 'f')
const id = computed(() => domId(formId, props.path))
// "" stays "" (empty number), otherwise a Number
const onInput = (value) => emit('update:modelValue', value === '' ? '' : Number(value))
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :for-id="id" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :required="!!field.req" @revert="emit('revert')">
    <InputText
      :id="id" type="number" inputmode="numeric" :model-value="modelValue ?? ''" :invalid="!!error" class="num-field" fluid
      v-bind="{ ...fieldAria(id, field.help, error), ...fieldRequired(field.req) }" data-focus-target @update:model-value="onInput"
    />
  </FieldShell>
</template>

<style scoped>
.num-field { max-width: 180px; }
</style>
