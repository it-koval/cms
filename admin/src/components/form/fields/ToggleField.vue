<script setup>
import { computed, inject } from 'vue'
import ToggleSwitch from 'primevue/toggleswitch'
import FieldShell from '../FieldShell.vue'
import { domId, fieldEmits, fieldProps, fieldPt } from '../fieldProps.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const formId = inject('formId', 'f')
const id = computed(() => domId(formId, props.path))
// ToggleSwitch keeps its own copy of the value and shows a click even when the parent does not take it, so a guard: only a real change goes out
const onToggle = (v) => { if (!!v !== !!props.modelValue) emit('update:modelValue', !!v) }
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :required="!!field.req" @revert="emit('revert')">
    <template #label>
      <span class="tgl">
        <ToggleSwitch :input-id="id" :model-value="!!modelValue" :invalid="!!error" :pt="fieldPt('switch', id, field.help, error, !!field.req)" @update:model-value="onToggle" />
        <label :for="id">{{ field.label }}<span v-if="field.req" class="req" aria-hidden="true">*</span></label>
      </span>
    </template>
  </FieldShell>
</template>

<style scoped>
.tgl { display: inline-flex; align-items: center; gap: 8px; font-size: var(--t-sm); color: var(--ink); cursor: pointer; }
.tgl label { cursor: pointer; }
</style>
