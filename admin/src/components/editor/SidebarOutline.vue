<script setup>
// Sidebar mode «Структура»: the page as a list of sections. Click a row to edit it; the order changes by the handle of a row (useSortableList: a mouse or a finger drags it,
// the arrow keys move it from the handle, Home and End go to the ends, Escape cancels).
import { computed, inject, nextTick, ref } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Icon from '@/components/ui/Icon.vue'
import Silhouette from '@/components/ui/Silhouette.vue'
import { useSortableList } from '@/components/ui/useSortableList.js'
import { getSectionType, NO_H1_NOTICE, sectionName } from '@/schema/sections.js'
import { t } from '@/i18n/index.js'
import { EDITOR_KEY, EDITOR_UI_KEY, TPL_ID } from './editorState.js'
import { vp } from '@/utils/viewport.js'

const ed = inject(EDITOR_KEY)
const ui = inject(EDITOR_UI_KEY)

const body = ref(null)
// one move of a list: ONE section changed its place and the others kept their order, so the changed range is cur[i..j] and next[i..j] (the first and the last place that differ).
// The section at the start of the range of `next` came from the end of the range (it went up) or the section at the start of `cur` went to the end (it went down).
// editorState.reorder(from, to) puts `from` at the place of `to`.
function onSort(next) {
  const cur = ed.sections
  let i = 0
  while (i < next.length && next[i].id === cur[i]?.id) i++
  if (i >= next.length) return
  let j = next.length - 1
  while (j > i && next[j].id === cur[j].id) j--
  const handle = document.activeElement
  if (next[i].id === cur[j].id) ui.reorderSec(cur[j].id, cur[i].id)
  else ui.reorderSec(cur[i].id, cur[j].id)
  // the renderer may re-insert the moved row and a browser drops the focus of a moved node: the handle gets it back
  if (handle?.matches?.('[data-sort-handle]')) nextTick(() => { if (handle.isConnected && document.activeElement !== handle) handle.focus({ preventScroll: true }) })
}
const sort = useSortableList({ items: () => ed.sections, keyOf: (s) => s.id, labelOf: (s) => sectionName(s.type), onChange: onSort, scrollEl: () => body.value })
// the label of a row: what it opens, then the states it is in, each a phrase of its own
const tplLabel = computed(() => [
  t('editor.outline_edit_tpl', { name: ed.template.name }),
  ed.tplInfo.chg && t('editor.outline_state_changed'),
  ed.tplInfo.err && t('editor.outline_state_missing'),
].filter(Boolean).join(', '))
const h = (type) => (getSectionType(type) ? getSectionType(type).h : 90)
const rowLabel = (s) => {
  const st = ed.info[s.id]
  return [
    t('editor.outline_edit_sec', { name: sectionName(s.type) }),
    st.chg && t(st.isNew ? 'editor.outline_state_new' : 'editor.outline_state_changed'),
    st.err && t('editor.outline_state_missing'),
    s.hidden && t('editor.outline_state_hidden'),
  ].filter(Boolean).join(', ')
}
const help = computed(() => {
  if (ed.readOnly) return t('editor.outline_help_readonly')
  if (ed.hasFields) return t(vp.touch ? 'editor.outline_help_fields_touch' : 'editor.outline_help_fields')
  return t(vp.touch ? 'editor.outline_help_touch' : 'editor.outline_help')
})
</script>

<template>
  <div id="sbBody" ref="body" class="sb-body">
    <p class="sb-help">{{ help }}</p>
    <Message v-if="!ed.hasH1" class="no-h1" severity="warn" size="small" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }">
      <template #icon><Icon name="alert" size="s16" /></template>
      <span>{{ NO_H1_NOTICE }} <Button v-if="ed.canAdd" type="button" variant="link" size="small" class="no-h1-add" :label="t('editor.outline_add_start')" @click="ui.addAt(0)" /></span>
    </Message>
    <div class="ol-wrap">
      <svg class="reg" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><circle cx="7" cy="7" r="4" /><path d="M7 0v14M0 7h14" /></svg>
      <div class="ol-list">
        <!-- the template's own fields: always the first row, not movable -->
        <div v-if="ed.hasFields" :class="['ol-row', 'ol-fixed', { on: ed.sb === 'tpl' }]" :data-id="TPL_ID">
          <Button type="button" class="ol-go" variant="text" severity="secondary" plain :aria-label="tplLabel" @click="ui.openTpl({ scroll: 'start' })">
            <span :class="['ol-th', { chg: ed.tplInfo.chg }]"><Icon name="sliders" size="s20" /></span>
            <span class="ol-tx">
              <b>{{ t('editor.sb_tpl', { name: ed.template.name }) }}</b>
              <span class="ol-tags">
                <span v-if="ed.tplInfo.chg" class="ol-m"><span class="pmark" aria-hidden="true"><i /></span>{{ t('editor.outline_tpl_changed') }}</span>
                <span v-if="ed.tplInfo.err" class="ol-e"><i />{{ t('editor.outline_empty') }}</span>
                <span v-if="!ed.tplInfo.chg && !ed.tplInfo.err">{{ t('editor.outline_tpl_first') }}</span>
              </span>
            </span>
          </Button>
        </div>
        <div v-if="ed.hasFields && ed.sections.length" class="ol-sub">{{ t('editor.outline_sections_head') }}</div>
        <p v-if="ed.hasFields && !ed.sections.length" class="ol-sub-empty">{{ t('editor.outline_no_sections') }}</p>
        <div
          v-for="s in sort.rows.value" :key="s.id" :ref="sort.setItemRef(s.id)" :data-id="s.id"
          :class="['ol-row', { on: s.id === ed.sel && ed.sb !== 'tpl', hid: s.hidden, dragging: sort.dragKey.value === s.id }]"
        >
          <Button
            v-if="!ed.readOnly" type="button" variant="text" severity="secondary" size="small" class="ol-grip" v-bind="sort.handleProps(s)"
          ><template #icon><Icon name="grip" size="s16" /></template></Button>
          <Button type="button" class="ol-go" variant="text" severity="secondary" plain :aria-label="rowLabel(s)" @click="ui.openForm(s.id, { scroll: 'start' })">
            <span :class="['ol-th', { chg: ed.info[s.id].chg }]"><Silhouette :type="s.type" :w="184" :h="h(s.type)" /></span>
            <span class="ol-tx">
              <b>{{ sectionName(s.type) }}</b>
              <span class="ol-tags">
                <span v-if="ed.info[s.id].chg" class="ol-m"><span class="pmark" aria-hidden="true"><i /></span>{{ ed.info[s.id].isNew ? t('editor.chip_new') : t('editor.outline_sec_changed') }}</span>
                <span v-if="ed.info[s.id].err" class="ol-e"><i />{{ t('editor.outline_empty') }}</span>
                <span v-if="s.hidden">{{ t('editor.outline_state_hidden') }}</span>
              </span>
            </span>
          </Button>
        </div>
        <!-- the list the template fills by itself: shown last, as on the page -->
        <div v-if="ed.listing" class="ol-row ol-auto">
          <Button type="button" class="ol-go" variant="text" severity="secondary" plain :aria-label="t('editor.outline_auto_label', { label: ed.listing.label })" @click="ui.showListing()">
            <span class="ol-th"><Icon name="refresh" size="s16" /></span>
            <span class="ol-tx"><b>{{ ed.listing.label }}</b><span class="ol-tags"><span>{{ t('editor.outline_auto') }}</span></span></span>
          </Button>
        </div>
      </div>
      <i class="cm-b" />
    </div>
    <Button v-if="ed.canAdd" type="button" class="ol-add" severity="secondary" variant="outlined" :label="t('editor.add_section')" @click="ui.addAt(ed.sections.length)"><template #icon><Icon name="plus" size="s16" /></template></Button>
    <div class="sr" role="status" aria-live="polite">{{ sort.liveMessage.value }}</div>
    <div class="ol-leg">
      <div><span class="pmark" aria-hidden="true"><i /></span>{{ t('editor.outline_legend_changed') }}</div>
      <div><span class="leg-sel" />{{ ed.hasFields ? t('editor.outline_legend_sel_fields') : t('editor.outline_legend_sel') }}</div>
    </div>
  </div>
</template>

<style scoped>
.reg { color: var(--ink-2); }
.no-h1 { margin: 10px 0 2px; }
.no-h1-add.p-button { color: var(--ink); min-height: 0; padding: 0; vertical-align: baseline; }
.ol-row .ol-go.p-button { flex: 1; min-width: 0; justify-content: flex-start; text-align: left; padding: 2px; height: auto; min-height: 44px; border: 0; background: none; cursor: pointer; border-radius: 4px; }
.ol-grip.p-button { flex: none; color: var(--ink-3); } /* the cursor of the handle is set by useSortableList (inline) */
.ol-add.p-button { width: calc(100% - 28px); margin: 14px 14px 0; border-style: dashed; }
.leg-sel { width: 14px; height: 10px; border: 2px solid var(--cy); border-radius: 2px; display: inline-block; }
</style>
