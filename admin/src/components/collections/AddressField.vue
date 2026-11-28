<script setup>
// The address field of a record in a language that has a URL prefix: «/en» stays in front, the client edits the rest.
//   mode 'url'  — the stored value includes the prefix («/en/custom-ring», a product): the input holds «/custom-ring». An EMPTY input stores '' (never the bare «/en»,
//                 which is the language's home page); a stored bare prefix shows as an empty input
//   mode 'slug' — the stored value has none («custom-ring», an article; its page is «/en/custom-ring»): the fixed part is «/en/»
// It does what a TextField does (label, «n / max», magenta mark, error) around a prefixed input (PageUrlInput), so the SEO tab looks the same as for the main language.
import { computed } from 'vue'
import FieldShell from '@/components/form/FieldShell.vue'
import PageUrlInput from '@/components/pages/PageUrlInput.vue'
import { fieldAria, fieldEmits, fieldProps, fieldRequired } from '@/components/form/fieldProps.js'
import { pathPrefix, prefix, unprefix } from '@/utils/locales.js'
import { t } from '@/i18n/index.js'

const props = defineProps({ ...fieldProps, locale: { type: String, required: true }, mode: { type: String, default: 'url' } })
const emit = defineEmits(fieldEmits)
const id = computed(() => `adr-${props.path}`)
const fixed = computed(() => pathPrefix(props.locale) + (props.mode === 'slug' ? '/' : ''))
const shown = computed(() => {
  const v = String(props.modelValue ?? '')
  if (props.mode === 'slug' || !v) return v
  const rest = unprefix(v, props.locale)
  return rest === '/' ? '' : rest
})
const budget = computed(() => (props.field.max ? { n: shown.value.length, max: props.field.max } : null))

function onInput(raw) {
  if (props.mode === 'slug') { emit('update:modelValue', raw); return }
  if (!raw.trim() || raw.trim() === '/') { emit('update:modelValue', ''); return } // nothing typed yet: not «/en»
  emit('update:modelValue', prefix(raw.startsWith('/') ? raw : '/' + raw, props.locale)) // the api adds the prefix too; the field keeps what it shows
}
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :for-id="id" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :budget="budget" :required="!!field.req" @revert="emit('revert')">
    <PageUrlInput
      :id="id" :model-value="shown" :prefix="fixed" :prefix-tip="t('collections.af_fixed', { prefix: fixed })" :invalid="!!error"
      v-bind="{ ...fieldAria(id, field.help, error), ...fieldRequired(field.req) }" data-focus-target @update:model-value="onInput"
    />
  </FieldShell>
</template>
