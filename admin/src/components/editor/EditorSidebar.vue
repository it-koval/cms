<script setup>
// The ONE sidebar on the left. Exactly one mode on screen, never two panels:
//   «Структура» (home) · «Добавить секцию» (block library) · the selected section's form.
// SPEC 13.3 I20: it is a Drawer of PrimeVue (position left, no mask, not modal, not dismissable): a click on the page behind does not close it, Tab and the page stay reachable,
// and from 768 px PageEditor gives the preview a left margin as wide as the panel. It is a MODELESS layer of the coordinator (overlayStack.js): Escape steps back (full size, then
// the structure, then collapsed), and hasOpenOverlay() does not count it. A phone shows it over the whole area under the top bar, or hides it when «Предпросмотр» is picked (CSS, no remount).
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import Drawer from 'primevue/drawer'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { tip } from '@/primevue/tip.js'
import { vp } from '@/utils/viewport.js'
import SidebarOutline from './SidebarOutline.vue'
import SidebarLibrary from './SidebarLibrary.vue'
import SidebarForm from './SidebarForm.vue'
import SidebarTemplate from './SidebarTemplate.vue'
import SidebarTools from './SidebarTools.vue'
import { getSectionType, sectionName } from '@/schema/sections.js'
import { t } from '@/i18n/index.js'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

const ed = inject(EDITOR_KEY)
const ui = inject(EDITOR_UI_KEY)
const root = ref(null)
const form = ref(null)
const tplForm = ref(null)

const n = computed(() => ed.sections.length)
const sec = computed(() => ed.curSec)
const secIdx = computed(() => (sec.value ? ed.indexOf(sec.value.id) : -1))
const prev = computed(() => ed.sections[secIdx.value - 1] || null)
const next = computed(() => ed.sections[secIdx.value + 1] || null)
const about = computed(() => (sec.value && getSectionType(sec.value.type) ? getSectionType(sec.value.type).about : ''))
const label = computed(() => (ed.sb === 'lib' ? t('editor.sb_lib') : ed.sb === 'tpl' && ed.template ? t('editor.sb_tpl', { name: ed.template.name }) : ed.sb === 'form' && sec.value ? t('editor.sb_form', { name: sectionName(sec.value.type) }) : t('editor.sb_outline')))
const tplChip = computed(() => (ed.tplInfo.chg ? t('editor.edits_count', { count: ed.tplInfo.n }) : ''))
const where = computed(() => {
  const at = Math.min(ed.insertAt, n.value)
  const nm = (i) => sectionName(ed.sections[i].type)
  return at <= 0 ? t('editor.place_start') : at >= n.value ? t('editor.place_end', { name: nm(n.value - 1) }) : t('editor.place_between', { a: nm(at - 1), b: nm(at) })
})
const chip = computed(() => {
  if (!sec.value) return null
  const st = ed.info[sec.value.id]
  if (st.isNew) return { text: t('editor.chip_new'), dot: false }
  const ch = st.keys.length + (ed.pubById[sec.value.id] && !!ed.pubById[sec.value.id].hidden !== !!sec.value.hidden ? 1 : 0)
  return ch ? { text: t('editor.edits_count', { count: ch }), dot: true } : null
})

/** Escape on the sidebar: the full size first, then «Структура», then collapsed (what PageEditor did on its own before the sidebar became a layer). */
function stepBack() {
  if (!ed.sb) return
  if (ed.sbFull) ui.toggleFull()
  else if (ed.sb === 'outline') ui.collapseSb(true)
  else ui.goSb('outline', { focus: 'row' })
}
const layer = useLayer({ close: stepBack, modeless: true, restoreFocus: false })

// PrimeVue's focus trap is on every Drawer, also a modeless one; here Tab must leave the panel for the top bar and the page, so its two sentinels go (the trap lives on them)
function releaseTrap() {
  // the directive creates the sentinels in its `mounted`, which Vue runs right AFTER the `enter` hook that emits `show`: wait for it
  nextTick(removeSentinels)
}
function removeSentinels() {
  const panel = root.value && root.value.closest('.p-drawer')
  if (!panel) return
  panel.$_pfocustrap_mutationobserver?.disconnect() // it would move the focus into the panel when the sentinels are removed
  panel.querySelectorAll(':scope > .p-hidden-accessible').forEach((el) => el.remove())
}
// the panel starts under the top bar (and under the banner «Страницу изменили…»): the mask of the Drawer is fixed on the whole window, so the offset is a variable of the body
let observer = null
function measure() {
  const main = document.querySelector('.ed-main')
  const rootEl = document.querySelector('.ed-root')
  if (main && rootEl) document.body.style.setProperty('--ed-top-h', `${Math.max(0, Math.round(main.getBoundingClientRect().top - rootEl.getBoundingClientRect().top))}px`)
}
onMounted(() => {
  measure()
  const main = document.querySelector('.ed-main')
  if (typeof ResizeObserver !== 'undefined' && main) { observer = new ResizeObserver(measure); observer.observe(main) }
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', measure)
  document.body.style.removeProperty('--ed-top-h')
})
const hiddenOnPhone = computed(() => vp.phone && ed.pane === 'preview') // a phone shows the sidebar or the page, never both
const q = (sel) => root.value && root.value.querySelector(sel)
function focusHead() { const h = q('#sbT'); if (h) h.focus({ preventScroll: true }) }
function focusRow(id) {
  const el = q(`.ol-row[data-id="${id}"] .ol-go`)
  if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }) } else focusHead()
}
/** after a reorder in «Структура» focus stays on the handle of the moved row (a move from the page keeps the row itself) */
function focusRowAct(id) {
  const row = q(`.ol-row[data-id="${id}"]`)
  const b = row && (row.querySelector('[data-sort-handle]:not([disabled])') || row.querySelector('.ol-go'))
  if (b) b.focus({ preventScroll: true })
}
function focusAct(act, alt) {
  const b = q(`[data-act="${act}"]:not([disabled])`) || (alt && q(`[data-act="${alt}"]:not([disabled])`))
  if (b) b.focus({ preventScroll: true }); else focusHead()
}
const body = () => q('.sb-body')
defineExpose({
  focusHead, focusRow, focusRowAct, focusAct, body,
  focusField: (path) => { const f = () => (ed.sb === 'tpl' ? tplForm.value : form.value); return f() ? f().focusField(path) : nextTick().then(() => f() && f().focusField(path)) },
  focusFirst: (select) => (ed.sb === 'tpl' ? tplForm.value : form.value) && (ed.sb === 'tpl' ? tplForm.value : form.value).focusFirst(select),
})
</script>

<template>
  <Drawer
    id="sb" :visible="!!ed.sb" position="left" :modal="false" :dismissable="false" :close-on-escape="false" :show-close-icon="false" :block-scroll="false" v-bind="layer.bind"
    :class="['itk-ed-sb', { 'is-full': ed.sbFull, 'is-form': ed.sb === 'form' }]" :data-mode="ed.sb || undefined" :aria-label="label"
    :pt="{ mask: { class: ['itk-ed-sb-mask', { 'itk-ed-sb-off': hiddenOnPhone }] } }" @show="releaseTrap"
  >
    <template #container>
      <div ref="root" class="sb-root">
        <div v-if="ed.sb" :key="ed.sb" class="sb-main in">
          <!-- Структура -->
          <header v-if="ed.sb === 'outline'" class="sb-h">
            <div class="sb-ti">
              <div class="sb-t"><h2 id="sbT" tabindex="-1">{{ t('editor.outline_title') }}</h2><p>{{ t('editor.sections_count', { count: n }) }}</p></div>
              <SidebarTools />
            </div>
          </header>
          <!-- Добавить секцию -->
          <header v-else-if="ed.sb === 'lib'" class="sb-h">
            <div class="sb-nav">
              <Button v-tooltip.bottom="tip(t('editor.back_to_outline'))" type="button" variant="text" size="small" class="sb-back" :label="t('editor.outline_title')" @click="ui.goSb('outline', { focus: 'row' })"><template #icon><Icon name="chevL" size="s16" /></template></Button>
              <i class="sp" />
              <SidebarTools />
            </div>
            <div class="sb-ti"><div class="sb-t"><h2 id="sbT" tabindex="-1">{{ t('editor.add_section') }}</h2><p>{{ where }}</p></div></div>
          </header>
          <!-- поля шаблона -->
          <header v-else-if="ed.sb === 'tpl' && ed.template" class="sb-h">
            <div class="sb-nav">
              <Button v-tooltip.bottom="tip(t('editor.back_to_outline'))" type="button" variant="text" size="small" class="sb-back" :label="t('editor.outline_title')" @click="ui.goSb('outline', { focus: 'row' })"><template #icon><Icon name="chevL" size="s16" /></template></Button>
              <i class="sp" />
              <SidebarTools />
            </div>
            <div class="sb-ti">
              <div class="sb-t">
                <div class="sb-tt">
                  <h2 id="sbT" tabindex="-1">{{ t('editor.sb_tpl', { name: ed.template.name }) }}</h2>
                  <Tag v-if="tplChip" severity="secondary" class="tag-draft" :value="tplChip"><template #icon><span class="dot" aria-hidden="true" /></template></Tag>
                </div>
                <p v-tooltip.bottom="tip(ed.template.about)" class="cl">{{ ed.template.about }}</p>
              </div>
            </div>
          </header>
          <!-- форма секции -->
          <header v-else-if="ed.sb === 'form' && sec" class="sb-h">
            <div class="sb-nav">
              <Button v-tooltip.bottom="tip(t('editor.back_to_outline'))" type="button" variant="text" size="small" class="sb-back" :label="t('editor.outline_title')" @click="ui.goSb('outline', { focus: 'row' })"><template #icon><Icon name="chevL" size="s16" /></template></Button>
              <i class="sp" />
              <Button
                v-tooltip.bottom="tip(t('editor.sec_prev'))" type="button" variant="text" severity="secondary" size="small" class="sb-up" data-act="sb-prev" aria-describedby="sbT"
                :aria-label="prev ? t('editor.sec_prev_named', { name: sectionName(prev.type) }) : t('editor.sec_prev')" :disabled="!prev" @click="ui.stepSection(-1)"
              ><template #icon><Icon name="chevD" size="s16" /></template></Button>
              <Button
                v-tooltip.bottom="tip(t('editor.sec_next'))" type="button" variant="text" severity="secondary" size="small" data-act="sb-next" aria-describedby="sbT"
                :aria-label="next ? t('editor.sec_next_named', { name: sectionName(next.type) }) : t('editor.sec_next')" :disabled="!next" @click="ui.stepSection(1)"
              ><template #icon><Icon name="chevD" size="s16" /></template></Button>
              <SidebarTools />
            </div>
            <div class="sb-ti">
              <div class="sb-t">
                <div class="sb-tt">
                  <h2 id="sbT" tabindex="-1">{{ sectionName(sec.type) }}</h2>
                  <Tag v-if="chip" severity="secondary" class="tag-draft" :value="chip.text"><template v-if="chip.dot" #icon><span class="dot" aria-hidden="true" /></template></Tag>
                </div>
                <p v-tooltip.bottom="tip(about)" class="cl">{{ about }}</p>
              </div>
            </div>
          </header>

          <SidebarOutline v-if="ed.sb === 'outline'" />
          <SidebarLibrary v-else-if="ed.sb === 'lib'" />
          <SidebarTemplate v-else-if="ed.sb === 'tpl' && ed.template" ref="tplForm" />
          <SidebarForm v-else-if="ed.sb === 'form' && sec" ref="form" />
        </div>
      </div>
    </template>
  </Drawer>
</template>
