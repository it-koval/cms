<script setup>
// A Select of PrimeVue for the dialogs and the filters of the pages (SPEC 4.6.1 Д6, Е2; 13.6 П4 variant A): the values are strings, an option with the value '' shows its OWN label through the #value slot
// (Select of PrimeVue treats '' as «nothing chosen» and would show a blank). A pick of the SAME option again changes nothing and emits nothing.
//   <PageSelect id="np-parent" :model-value="parent" :options="[{ value: '', label: 'Верхний уровень' }, { value: 'p1', label: 'О нас', lvl: 1 }]" @update:model-value="parent = $event" />
// options: [{ value, label, lvl?, disabled? }]; `lvl` indents the option in the list (a tree of pages); `id` is the id of the focusable control (a <label for> points to it);
// `labelledby` / `describedby` / `ariaLabel` name it; `invalid` sets aria-invalid; `filter` adds the search box of long lists.
import { computed } from 'vue'
import Select from 'primevue/select'
import { asText, labelOf, NBSP, pickHandler } from '@/utils/selectValue.js'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: String, default: '' },
  options: { type: Array, required: true },
  id: { type: String, default: undefined },
  labelledby: { type: String, default: undefined },
  describedby: { type: String, default: undefined },
  ariaLabel: { type: String, default: undefined },
  placeholder: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  invalid: { type: Boolean, default: false },
  filter: { type: Boolean, default: false },
  fluid: { type: Boolean, default: true }, // a toolbar select on a desktop is as wide as its text
})
const emit = defineEmits(['update:modelValue'])
const current = computed(() => asText(props.modelValue))
const shown = computed(() => labelOf(props.options, current.value))
const onPick = pickHandler(() => current.value, emit)
const pt = computed(() => ({ label: { 'aria-describedby': props.describedby, 'data-focus-target': '' } }))
</script>

<template>
  <Select
    v-bind="$attrs" :label-id="id" :aria-labelledby="labelledby" :aria-label="ariaLabel" :options="options" option-label="label" option-value="value" option-disabled="disabled"
    :model-value="current" :disabled="disabled" :invalid="invalid" :filter="filter" append-to="body" scroll-height="50vh" :fluid="fluid" :pt="pt" @update:model-value="onPick"
  >
    <template #value="{ placeholder: ph }">{{ shown ?? ph ?? (placeholder || NBSP) }}</template>
    <template #option="{ option }"><span :style="option.lvl ? { paddingLeft: option.lvl * 14 + 'px' } : undefined">{{ option.label }}</span></template>
  </Select>
</template>
