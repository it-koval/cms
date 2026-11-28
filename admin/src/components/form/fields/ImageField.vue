<script setup>
// Photo: value { src, alt, crop? }. «Заменить» opens the media picker; crop ratio is a select (as shown: «Как есть», 1:1, 4:3, 16:9, 3:4).
import { computed, inject, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import { PREVIEW, thumbUrl } from '@/utils/media.js'
import FieldShell from '../FieldShell.vue'
import MediaPickerDialog from '../MediaPickerDialog.vue'
import Icon from '@/components/ui/Icon.vue'
import { domId, fieldAria, fieldEmits, fieldProps, fieldPt, fieldRequired } from '../fieldProps.js'
import { t } from '@/i18n/index.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const NBSP = String.fromCharCode(160) // an empty Select label keeps the height of a line
const formId = inject('formId', 'f')
const id = computed(() => domId(formId, props.path))
const val = computed(() => props.modelValue || { src: '', alt: '' })
const picking = ref(false)
const CROPS = ['', '1:1', '4:3', '16:9', '3:4']
const cropOptions = computed(() => CROPS.map((c) => ({ value: c, label: c ? t('forms.image_crop', { ratio: c }) : t('forms.image_crop_none') })))
const cropShown = computed(() => cropOptions.value.find((o) => o.value === (val.value.crop || ''))?.label)
const aria = computed(() => ({ ...fieldAria(id.value, props.field.help, props.error), ...fieldRequired(props.field.req) }))

function set(patch) {
  const next = { ...val.value, ...patch }
  if (!next.crop) delete next.crop
  emit('update:modelValue', next)
}
// Select announces a pick of the same frame again as a change
const setCrop = (c) => { if ((c || '') !== (val.value.crop || '')) set({ crop: c }) }
function onPick(m) {
  const next = { src: m.src, alt: val.value.alt || m.alt }
  emit('update:modelValue', next) // a new photo drops the old crop
}
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :label-id="id" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :required="!!field.req" @revert="emit('revert')">
    <div class="imgf">
      <div class="ph">
        <img v-if="val.src" :src="thumbUrl(val.src, PREVIEW)" alt="" :style="val.crop ? { aspectRatio: val.crop.replace(':', '/') } : undefined">
        <span v-else class="ph-none">{{ t('forms.image_none') }}</span>
      </div>
      <div class="meta">
        <label class="s" :for="id + '_alt'">{{ t('forms.alt_label') }}</label>
        <InputText :id="id + '_alt'" type="text" :model-value="val.alt" :placeholder="t('forms.alt_placeholder')" autocomplete="off" fluid :invalid="!!error" v-bind="aria" data-focus-target @update:model-value="set({ alt: $event })" />
        <div class="btns">
          <Button type="button" size="small" severity="secondary" variant="outlined" :label="t(val.src ? 'forms.image_replace' : 'forms.image_choose')" v-bind="aria" data-focus-target @click="picking = true">
            <template #icon><Icon name="swap" size="s14" /></template>
          </Button>
          <Select
            :options="cropOptions" option-label="label" option-value="value" :model-value="val.crop || ''" :disabled="!val.src" :aria-label="t('forms.image_frame')" size="small"
            append-to="body" :pt="fieldPt('select', id, field.help, error, !!field.req)" @update:model-value="setCrop"
          >
            <template #value>{{ cropShown ?? NBSP }}</template>
          </Select>
        </div>
      </div>
    </div>
    <MediaPickerDialog v-model:open="picking" @pick="onPick" />
  </FieldShell>
</template>

<style scoped>
.ph-none { display: grid; place-items: center; height: 100%; color: var(--ink-3); font-size: 12px; }
</style>
