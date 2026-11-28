<script setup>
// A Select of PrimeVue for a filter or a sort whose first option has the value '' («Любой», «По умолчанию»).
// Select turns '' into «nothing chosen» and would show a blank, so the #value slot shows the label of the option that matches OUR model (SPEC 13.6 П4, variant A).
// Select also announces a pick of the SAME option again as a change: nothing is emitted then, so a handler with a side effect (a request, a URL) never runs twice.
//   <AnySelect :model-value="f.status" :options="[{ value: '', label: 'Любой' }, { value: 'new', label: 'Новая' }]" :aria-label="…" @update:model-value="…" />
// `labelId` + `ariaLabelledby` (a visible label) or `ariaLabel` name the control. Values are strings.
import { computed } from 'vue'
import Select from 'primevue/select'

const props = defineProps({
  modelValue: { type: String, default: '' },
  options: { type: Array, required: true }, // [{ value, label }]
  ariaLabel: { type: String, default: undefined },
  ariaLabelledby: { type: String, default: undefined },
  labelId: { type: String, default: undefined },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
const NBSP = String.fromCharCode(160)
const shown = computed(() => props.options.find((o) => o.value === props.modelValue)?.label)
const pick = (v) => { if (String(v ?? '') !== props.modelValue) emit('update:modelValue', String(v ?? '')) }
</script>

<template>
  <Select
    :model-value="modelValue" :options="options" option-label="label" option-value="value" :aria-label="ariaLabel" :aria-labelledby="ariaLabelledby" :label-id="labelId" :disabled="disabled"
    append-to="body" @update:model-value="pick"
  >
    <template #value>{{ shown ?? NBSP }}</template>
  </Select>
</template>
