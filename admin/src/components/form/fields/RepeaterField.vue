<script setup>
// List of items, each with its own sub-fields (field.sub). Add, remove (with an «вернуть» toast), reorder by the handle, collapse.
// With field.dup the row has a «Дублировать» button: a copy with new _id (nested ones too) goes right under the original and opens.
// One item is open at a time; the open item is kept in the SchemaForm context so the page editor can open an item by path.
// An item is an AccordionPanel; the handle and the buttons stand BESIDE its header (a button inside a button is not valid, and the arrow keys of the header must not meet them).
// A read-only form draws the same items as a plain list, every item open.
import { computed, inject, nextTick, reactive } from 'vue'
import Accordion from 'primevue/accordion'
import AccordionContent from 'primevue/accordioncontent'
import AccordionHeader from 'primevue/accordionheader'
import AccordionPanel from 'primevue/accordionpanel'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { thumbUrl } from '@/utils/media.js'
import FieldShell from '../FieldShell.vue'
import RepeaterBody from './RepeaterBody.vue'
import Icon from '@/components/ui/Icon.vue'
import { NOTE_PT } from '../notePt.js'
import { useSortableList } from '@/components/ui/useSortableList.js'
import { useToast } from '@/components/ui/useToast.js'
import { tip } from '@/primevue/tip.js'
import { fieldAria, fieldEmits, fieldProps, domId } from '../fieldProps.js'
import { defaultItem, duplicateItem, repeaterSummary, repeaterThumb, repeaterTitle } from '@/utils/fields.js'
import { t } from '@/i18n/index.js'

const props = defineProps(fieldProps)
const emit = defineEmits(fieldEmits)
const toast = useToast()
const formId = inject('formId', 'f')
const ctx = inject('schemaForm', null)
const roRef = inject('formReadonly', null)
const ro = computed(() => !!(roRef && roRef.value)) // a read-only form shows every item open
const local = reactive({})
const openMap = ctx ? ctx.open : local
const id = computed(() => domId(formId, props.path))
const list = computed(() => props.modelValue || [])
const openId = computed(() => openMap[props.path] || null)
// itemTitle / itemSummary set: the new look of a row (long titles wrap, a photo as the thumbnail)
const templated = computed(() => !!((props.field.itemTitle && props.field.itemTitle.length) || (props.field.itemSummary && props.field.itemSummary.length)))
const itemKey = (it, i) => it._id || i

const commit = (arr) => emit('update:modelValue', arr)
// Accordion tells which item the person opened (null: the open one was closed); the same value again changes nothing
const onValue = (v) => {
  const next = v ?? null
  if (next !== openId.value) openMap[props.path] = next
}

function onSort(next) {
  const handle = document.activeElement
  commit(next)
  // the node of the moved item may be re-inserted by the renderer, and a browser drops the focus of a moved node: give it back to the handle
  if (handle?.matches?.('[data-sort-handle]')) nextTick(() => { if (handle.isConnected && document.activeElement !== handle) handle.focus({ preventScroll: true }) })
}
const sort = useSortableList({
  items: list, keyOf: (it) => it._id ?? list.value.indexOf(it), labelOf: (it) => repeaterTitle(props.field, it, list.value.indexOf(it)), onChange: onSort,
})
const rows = computed(() => (ro.value ? list.value : sort.rows.value))

async function add() {
  const it = defaultItem(props.field)
  commit([...list.value, it])
  openMap[props.path] = it._id
  await nextTick()
  const rowEls = document.querySelectorAll(`#${CSS.escape(id.value)} .rep-i`)
  const el = rowEls.length && rowEls[rowEls.length - 1].querySelector('[data-focus-target],[contenteditable=true]')
  if (el) el.focus()
}
function del(i) {
  const it = list.value[i]
  commit(list.value.filter((_, k) => k !== i))
  toast.show(t('forms.repeater_removed'), { undoLabel: t('forms.repeater_undo'), undo: () => { const cur = [...(props.modelValue || [])]; cur.splice(i, 0, it); commit(cur) } })
}
async function dup(i) {
  const copy = duplicateItem(list.value[i])
  const a = [...list.value]
  a.splice(i + 1, 0, copy)
  commit(a)
  openMap[props.path] = copy._id
  toast.show(t('forms.repeater_duplicated'), { undoLabel: t('forms.repeater_undo'), undo: () => commit((props.modelValue || []).filter((x) => x._id !== copy._id)) })
  await nextTick()
  const row = document.querySelectorAll(`#${CSS.escape(id.value)} .rep-i`)[i + 1]
  if (row) row.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
function setSub(i, key, v) {
  const a = [...list.value]
  a[i] = { ...a[i], [key]: v }
  commit(a)
}
</script>

<template>
  <FieldShell :error-id="id + '_e'" :label="field.label" :path="path" :label-id="id + '_l'" :help-id="id + '_h'" :help="field.help" :error="error" :changed="changed" :top="top" :count="list.length" :required="!!field.req" @revert="emit('revert')">
    <div :id="id" role="group" :aria-labelledby="id + '_l'" v-bind="fieldAria(id, field.help, error)" :class="['rep', { tpl: templated, dup: field.dup }]">
      <div v-if="ro" class="rep-list">
        <div v-for="(it, i) in list" :key="itemKey(it, i)" class="rep-i" :data-i="i">
          <div class="rep-h">
            <img v-if="repeaterThumb(field, it).has && repeaterThumb(field, it).src" class="t" :src="thumbUrl(repeaterThumb(field, it).src)" alt="">
            <span v-else-if="repeaterThumb(field, it).has" class="t" />
            <div class="rep-tx">
              <b>{{ repeaterTitle(field, it, i) }}</b>
              <span v-if="repeaterSummary(field, it)">{{ repeaterSummary(field, it) }}</span>
            </div>
          </div>
          <div class="rep-b"><RepeaterBody :field="field" :item="it" :index="i" :path="path" @set="(k, v) => setSub(i, k, v)" /></div>
        </div>
      </div>
      <Accordion v-else :value="openId" @update:value="onValue">
        <AccordionPanel v-for="(it, n) in rows" :key="itemKey(it, n)" :value="it._id" class="rep-i" :data-i="n">
          <div :ref="sort.setItemRef(it._id)" :class="['rep-h', { dragging: sort.dragKey.value === it._id }]" data-sort-item>
            <Button type="button" severity="secondary" variant="text" size="small" class="rep-grip" v-bind="sort.handleProps(it)"><template #icon><Icon name="grip" size="s14" /></template></Button>
            <img v-if="repeaterThumb(field, it).has && repeaterThumb(field, it).src" class="t" :src="thumbUrl(repeaterThumb(field, it).src)" alt="">
            <span v-else-if="repeaterThumb(field, it).has" class="t" />
            <AccordionHeader class="rep-tx">
              <span class="rep-tt">
                <b>{{ repeaterTitle(field, it, n) }}</b>
                <span v-if="repeaterSummary(field, it)">{{ repeaterSummary(field, it) }}</span>
              </span>
            </AccordionHeader>
            <span class="acts">
              <Button v-if="field.dup" v-tooltip.bottom="tip(t('forms.repeater_duplicate'))" type="button" severity="secondary" variant="text" size="small" :aria-label="t('forms.repeater_duplicate')" @click="dup(n)"><template #icon><Icon name="copy" size="s14" /></template></Button>
              <Button v-tooltip.bottom="tip(t('forms.delete'))" type="button" severity="secondary" variant="text" size="small" :aria-label="t('forms.delete')" @click="del(n)"><template #icon><Icon name="trash" size="s14" /></template></Button>
            </span>
          </div>
          <AccordionContent>
            <div v-if="openId === it._id" class="rep-b"><RepeaterBody :field="field" :item="it" :index="n" :path="path" @set="(k, v) => setSub(n, k, v)" /></div>
          </AccordionContent>
        </AccordionPanel>
      </Accordion>
      <Message v-if="!list.length" severity="secondary" variant="outlined" size="small" :closable="false" :pt="NOTE_PT">
        <template #icon><Icon name="info" size="s16" /></template>
        {{ t('forms.repeater_empty') }}
      </Message>
      <Button v-if="!ro" type="button" size="small" severity="secondary" variant="outlined" class="rep-add ro-hide" data-focus-target :label="field.addLabel || t('forms.repeater_add')" @click="add"><template #icon><Icon name="plus" size="s14" /></template></Button>
      <div v-if="!ro" class="sr" role="status" aria-live="polite">{{ sort.liveMessage.value }}</div>
    </div>
  </FieldShell>
</template>
