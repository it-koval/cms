<script setup>
// The sub-fields of one repeater item (RepeaterField): a layout of FieldRenderers. `set(key, value)` goes up to the repeater, which owns the list.
import FieldLayout from '../FieldLayout.vue'
import FieldRenderer from './FieldRenderer.vue'
import { isMissing, reqMessage } from '@/utils/fields.js'

defineProps({
  field: { type: Object, required: true }, // the repeater field
  item: { type: Object, required: true },
  index: { type: Number, required: true },
  path: { type: String, required: true }, // the path of the repeater
})
const emit = defineEmits(['set'])
const subError = (sub, it) => (isMissing(sub, it[sub.k]) ? reqMessage(sub) : '')
</script>

<template>
  <FieldLayout :items="field.sub">
    <template #default="{ item: sub }">
      <FieldRenderer
        :field="sub" :path="`${path}.${index}.${sub.k}`" :model-value="item[sub.k]"
        :error="subError(sub, item)" @update:model-value="emit('set', sub.k, $event)"
      />
    </template>
  </FieldLayout>
</template>
