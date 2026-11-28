<script setup>
// Existing URL strings stay unchanged until their alt is edited; object metadata travels with the photo.
// The order is changed by the handle (useSortableList: a drag with a mouse or a finger, the arrow keys on the handle, Escape cancels); the remove button stays.
import { computed, inject, nextTick, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import { thumbUrl } from '@/utils/media.js'
import FieldShell from '../FieldShell.vue'
import MediaPickerDialog from '../MediaPickerDialog.vue'
import Icon from '@/components/ui/Icon.vue'
import { useSortableList } from '@/components/ui/useSortableList.js'
import { domId, fieldAria, fieldEmits, fieldProps, fieldRequired } from '../fieldProps.js'
import { t } from '@/i18n/index.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const formId = inject('formId', 'f')
const id = computed(() => domId(formId, props.path))
const list = computed(() => props.modelValue || [])
const picking = ref(false)
const srcOf = (p) => (p && typeof p === 'object' ? p.src : p) || ''
const add = (m) => emit('update:modelValue', [...list.value, { src: m.src, alt: m.alt || '' }])
const del = (i) => emit('update:modelValue', list.value.filter((_, k) => k !== i))
const altOf = (p) => (p && typeof p === 'object' ? p.alt : '') || ''
function setAlt(i, alt) {
  emit('update:modelValue', list.value.map((photo, k) => k === i ? { ...(photo && typeof photo === 'object' ? photo : { src: photo }), alt } : photo))
}

// A photo has no id of its own: its key is its address plus the number of earlier photos with the same address (the alt is NOT in it, or typing would remount the input)
const keyed = computed(() => {
  const seen = {}
  return list.value.map((photo) => {
    const src = srcOf(photo)
    seen[src] = (seen[src] || 0) + 1
    return { key: `${src}#${seen[src]}`, photo }
  })
})
function onSort(next) {
  const handle = document.activeElement
  emit('update:modelValue', next.map((r) => r.photo))
  // the node of the moved row may be re-inserted by the renderer, and a browser drops the focus of a moved node: give it back
  if (handle?.matches?.('[data-sort-handle]')) nextTick(() => { if (handle.isConnected && document.activeElement !== handle) handle.focus({ preventScroll: true }) })
}
const sort = useSortableList({ items: keyed, keyOf: (r) => r.key, labelOf: (r) => altOf(r.photo) || srcOf(r.photo).split('/').pop() || '', onChange: onSort })
</script>

<template>
  <FieldShell :label="field.label" :path="path" :label-id="id" :help-id="id + '_h'" :error-id="id + '_e'" :help="field.help" :error="error" :changed="changed" :top="top" :required="!!field.req" @revert="emit('revert')">
    <div class="photos-list">
      <div
        v-for="(row, n) in sort.rows.value" :key="row.key" :ref="sort.setItemRef(row.key)" :class="['photo-row', { dragging: sort.dragKey.value === row.key }]" data-sort-item
      >
        <Button type="button" severity="secondary" variant="text" size="small" class="photo-grip" v-bind="sort.handleProps(row)"><template #icon><Icon name="grip" size="s14" /></template></Button>
        <img :src="thumbUrl(srcOf(row.photo))" :alt="altOf(row.photo)">
        <div class="photo-meta">
          <label :for="id + '_alt_' + n">{{ t('forms.alt_label') }} · {{ n + 1 }}</label>
          <InputText :id="id + '_alt_' + n" type="text" :model-value="altOf(row.photo)" :placeholder="t('forms.alt_placeholder')" autocomplete="off" fluid @update:model-value="setAlt(n, $event)" />
        </div>
        <Button type="button" severity="secondary" variant="text" size="small" class="photo-del" :aria-label="t('forms.photos_remove')" @click="del(n)"><template #icon><Icon name="x" size="s14" /></template></Button>
      </div>
      <Button type="button" size="small" severity="secondary" variant="outlined" class="photo-add" data-focus-target :label="t('forms.photos_add')" v-bind="{ ...fieldAria(id, field.help, error), ...fieldRequired(field.req) }" @click="picking = true">
        <template #icon><Icon name="plus" /></template>
      </Button>
      <div class="sr" role="status" aria-live="polite">{{ sort.liveMessage.value }}</div>
    </div>
    <MediaPickerDialog v-model:open="picking" @pick="add" />
  </FieldShell>
</template>

<style scoped>
.photos-list{display:grid;gap:12px;min-width:0}
.photo-row{display:grid;grid-template-columns:auto 56px minmax(0,1fr) auto;gap:8px;align-items:start}
.photo-row.dragging{opacity:.55}
.photo-row img{width:56px;height:56px;object-fit:cover;border-radius:4px}
.photo-meta{display:grid;gap:4px;min-width:0}
.photo-meta label{font-size:var(--t-sm);color:var(--ink-2);overflow-wrap:anywhere}
.photo-add{justify-self:start}
</style>
