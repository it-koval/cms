<script setup>
// The SEO part of «Настройки страницы» (both windows): title and description in search with a recommended-length counter, and the image for social networks from the media library.
// 70 and 160 characters are advice: past them the field shows a note, nothing blocks saving. The value is { title, description, ogImage } (strings; '' = no image).
import { computed, nextTick, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import FieldShell from '@/components/form/FieldShell.vue'
import MediaPickerDialog from '@/components/form/MediaPickerDialog.vue'
import Icon from '@/components/ui/Icon.vue'
import { PAGE_FIELDS } from '@/schema/pages.js'
import { PREVIEW, thumbUrl } from '@/utils/media.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  modelValue: { type: Object, required: true },
  idPrefix: { type: String, required: true },
  titlePlaceholder: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const field = (k) => PAGE_FIELDS.find((f) => f.k === k) || {}
const set = (patch) => emit('update:modelValue', { ...props.modelValue, ...patch })

const ids = computed(() => ({ st: `${props.idPrefix}-st`, sd: `${props.idPrefix}-sd`, og: `${props.idPrefix}-og`, ogRemove: `${props.idPrefix}-og-rm` }))
const count = (v, max) => ({ n: [...String(v ?? '')].length, max })
const stBudget = computed(() => count(props.modelValue.title, field('seo.title').max))
const sdBudget = computed(() => count(props.modelValue.description, field('seo.description').max))
const stOver = computed(() => stBudget.value.n > stBudget.value.max)
const sdOver = computed(() => sdBudget.value.n > sdBudget.value.max)
// help first, then the note about the length: a screen reader reads both with the field
const describedBy = (id, over) => `${id}-h${over ? ` ${id}-w` : ''}`

const src = computed(() => props.modelValue.ogImage || '')
const picking = ref(false)
const broken = ref(false)
watch(src, () => { broken.value = false })
const focusPick = async () => { await nextTick(); document.getElementById(ids.value.og)?.focus() }
function openPicker() {
  // Touch activation may leave focus on body. Remember the persistent action as the Dialog's return target.
  document.getElementById(ids.value.og)?.focus({ preventScroll: true })
  picking.value = true
}
function onPick(m) {
  set({ ogImage: m.src })
  focusPick()
}
function remove() {
  set({ ogImage: '' })
  focusPick()
}
</script>

<template>
  <div class="seof">
    <FieldShell :label="field('seo.title').label" :for-id="ids.st" :help-id="`${ids.st}-h`" :help="t('pages.seo_title_help')" :budget="stBudget">
      <InputText
        :id="ids.st" :model-value="modelValue.title" fluid autocomplete="off" :placeholder="titlePlaceholder" :aria-describedby="describedBy(ids.st, stOver)"
        @update:model-value="set({ title: $event })"
      />
      <p v-if="stOver" :id="`${ids.st}-w`" class="warn"><Icon name="alert" size="s14" />{{ t('pages.seo_too_long', { max: stBudget.max }) }}</p>
    </FieldShell>

    <FieldShell :label="field('seo.description').label" :for-id="ids.sd" :help-id="`${ids.sd}-h`" :help="t('pages.seo_desc_help')" :budget="sdBudget">
      <Textarea
        :id="ids.sd" :model-value="modelValue.description" rows="3" auto-resize fluid :aria-describedby="describedBy(ids.sd, sdOver)"
        @update:model-value="set({ description: $event })"
      />
      <p v-if="sdOver" :id="`${ids.sd}-w`" class="warn"><Icon name="alert" size="s14" />{{ t('pages.seo_too_long', { max: sdBudget.max }) }}</p>
    </FieldShell>

    <FieldShell :label="field('seo.ogImage').label" :label-id="`${ids.og}-l`" :help-id="`${ids.og}-h`" :help="field('seo.ogImage').help">
      <div class="imgf seof-og">
        <div class="ph">
          <img v-if="src && !broken" :src="thumbUrl(src, PREVIEW)" alt="" @error="broken = true">
          <span v-else-if="src" class="ph-none seof-broken"><Icon name="image" size="s20" /></span>
          <span v-else class="ph-none">{{ t('forms.image_none') }}</span>
        </div>
        <div class="meta">
          <div class="btns">
            <Button
              :id="ids.og" type="button" size="small" severity="secondary" variant="outlined" :label="t(src ? 'forms.image_replace' : 'forms.image_choose')"
              :aria-labelledby="`${ids.og}-l ${ids.og}`" :aria-describedby="`${ids.og}-h`" @click="openPicker"
            >
              <template #icon><Icon name="swap" size="s14" /></template>
            </Button>
            <Button
              v-if="src" :id="ids.ogRemove" type="button" size="small" severity="secondary" variant="text" :label="t('pages.seo_image_remove')"
              :aria-label="t('pages.seo_image_remove_label')" :aria-describedby="`${ids.og}-h`" @click="remove"
            >
              <template #icon><Icon name="trash" size="s14" /></template>
            </Button>
          </div>
        </div>
        <span v-if="src" class="seof-path" :title="src">{{ src }}</span>
      </div>
      <MediaPickerDialog v-model:open="picking" @pick="onPick" />
    </FieldShell>
  </div>
</template>

<style scoped>
.warn { display: flex; gap: 6px; align-items: flex-start; margin: 4px 0 0; font-size: var(--t-xs); line-height: 1.4; color: var(--amber); font-weight: 560; }
.warn .ic { margin-top: 1px; flex: none; color: var(--amber); }
.seof-og { flex-wrap: wrap; row-gap: 6px; }
.seof-og .ph-none { display: grid; place-items: center; height: 100%; color: var(--ink-3); font-size: 12px; }
.seof-path { display: block; flex-basis: 100%; width: 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--t-xs); color: var(--ink-2); }
</style>
