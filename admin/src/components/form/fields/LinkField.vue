<script setup>
// Link: value { kind: 'page' | 'url' | 'modal', page: '/path', url: 'https://...' }
import { computed, inject } from 'vue'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import FieldShell from '../FieldShell.vue'
import { domId, fieldAria, fieldEmits, fieldProps, fieldPt, fieldRequired } from '../fieldProps.js'
import { usePageOptions } from '../usePageOptions.js'
import { homeUrl } from '@/utils/locales.js'
import { t } from '@/i18n/index.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const formId = inject('formId', 'f')
const id = computed(() => domId(formId, props.path))
const pages = usePageOptions()
const val = computed(() => props.modelValue || { kind: 'page', page: homeUrl(), url: '' })
const set = (patch) => emit('update:modelValue', { ...val.value, ...patch })
// a stored page address that is not in the list (deleted page) stays selectable
const opts = computed(() => (pages.value.some((p) => p.value === val.value.page) || !val.value.page ? pages.value : [...pages.value, { value: val.value.page, label: val.value.page }]))
const kinds = computed(() => [
  { value: 'page', label: t('forms.link_kind_page') },
  { value: 'url', label: t('forms.link_kind_url') },
  { value: 'modal', label: t('forms.link_kind_modal') },
])
const pt = computed(() => fieldPt('select', id.value, props.field.help, props.error, !!props.field.req))
// Select announces a pick of the same option again as a change
const setKind = (v) => { if (v !== val.value.kind) set({ kind: v }) }
const setPage = (v) => { if (v !== val.value.page) set({ page: v }) }
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :label-id="id" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :required="!!field.req" @revert="emit('revert')">
    <div class="linkf">
      <div class="row">
        <Select
          :options="kinds" class="linkf-kind" option-label="label" option-value="value" :model-value="val.kind" :aria-label="t('forms.link_type')" :invalid="!!error"
          append-to="body" scroll-height="50vh" :pt="pt" @update:model-value="setKind"
        />
        <Select
          v-if="val.kind === 'page'" :options="opts" option-label="label" option-value="value" :model-value="val.page" :aria-label="t('forms.link_page')" :invalid="!!error"
          :filter="opts.length > 8" append-to="body" scroll-height="50vh" :pt="pt" @update:model-value="setPage"
        />
        <InputText
          v-else-if="val.kind === 'url'" type="url" placeholder="https://" :aria-label="t('forms.link_address')" :model-value="val.url" :invalid="!!error" class="linkf-url"
          v-bind="{ ...fieldAria(id, field.help, error), ...fieldRequired(field.req) }" data-focus-target @update:model-value="set({ url: $event })"
        />
        <span v-else class="muted linkf-note">{{ t('forms.link_modal_note') }}</span>
      </div>
    </div>
  </FieldShell>
</template>

<style scoped>
.linkf-url { flex: 1; min-width: 0; }
.linkf-note { font-size: var(--t-sm); }
</style>
