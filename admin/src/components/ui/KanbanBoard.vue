<script setup>
// A board: columns of cards. A card goes to another column by dragging it, or with its own buttons «← / →» (Alt + ← / → on the card does the same). It draws and listens;
// the parent saves the change and gives the new items back (it may show the move at once and take it back when the save fails).
//
//   <KanbanBoard :columns="[{ value: 'new', label: 'Новая' }]" :items="rows" :column-of="(r) => r.work" :label="titleOf" :disabled="busy" @move="onMove">
//     <template #card="{ item }">…the card's content…</template>
//   </KanbanBoard>
//
// columns    [{ value, label, tone? }] in the order they stand; an item whose value is in none of them goes to the last column «Без значения» (only when there are such items)
// column-of  (item) => value of the column the item is in
// label      (item) => the name of a card for screen readers
// can-move   (item) => boolean | 'reason'  — a card that stays where it is (no right, no version in this language)
// A PHONE shows one column at a time (the tabs above the cards) and a card moves with «Переместить» (a list of columns), not with drag or the arrows.
// EVENTS     move({ item, from, to }) — `from` and `to` are column values; the order inside a column is not kept by the board
import { computed, reactive, ref } from 'vue'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import ActionMenu from './ActionMenu.vue'
import Icon from './Icon.vue'
import { tip } from '@/primevue/tip.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  columns: { type: Array, required: true },
  items: { type: Array, default: () => [] },
  itemKey: { type: String, default: 'id' },
  columnOf: { type: Function, required: true },
  label: { type: Function, default: (i) => String(i.id) },
  canMove: { type: Function, default: null },
  disabled: { type: Boolean, default: false },
  emptyText: { type: String, default: () => t('ui.kanban_empty') },
  ariaLabel: { type: String, default: () => t('ui.kanban_board') },
})
const emit = defineEmits(['move', 'blocked'])

const NONE = '\u0000none'
const known = computed(() => new Set(props.columns.map((c) => String(c.value))))
const strayed = computed(() => props.items.filter((i) => !known.value.has(String(props.columnOf(i) ?? ''))))
const cols = computed(() => [
  ...props.columns.map((c) => ({ ...c, value: String(c.value) })),
  ...(strayed.value.length ? [{ value: NONE, label: t('ui.kanban_none'), tone: 'none' }] : []),
])
const cards = (col) => props.items.filter((i) => (col.value === NONE ? !known.value.has(String(props.columnOf(i) ?? '')) : String(props.columnOf(i) ?? '') === col.value))
const idOf = (i) => String(i[props.itemKey])
const lockOf = (i) => (props.canMove ? props.canMove(i) : true)
const live = ref('')

/* ---------- a phone: one column at a time, «Переместить» ---------- */
const tab = ref(null)
const curTab = computed(() => {
  if (tab.value != null && cols.value.some((c) => c.value === tab.value)) return tab.value
  const first = cols.value.find((c) => cards(c).length) || cols.value[0]
  return first ? first.value : ''
})
const mv = reactive({ item: null })
const moveMenu = ref(null)
// the «Переместить» sheet (ActionMenu: a bottom sheet on a phone): one row per column the card may go to; choosing one moves the card and ActionMenu closes itself
const moveModel = computed(() => (mv.item ? props.columns.filter((c) => String(c.value) !== String(props.columnOf(mv.item) ?? '')) : [])
  .map((c) => ({ label: t('ui.kanban_to_column', { column: c.label }), icon: 'chevR', command: () => put(mv.item, String(c.value)) })))
function openMove(item, ev) { mv.item = item; moveMenu.value?.toggle(ev) }

/* ---------- moving ---------- */
function put(item, to) {
  if (props.disabled) return
  const verdict = lockOf(item)
  if (verdict !== true) {
    const why = typeof verdict === 'string' ? verdict : t('ui.kanban_locked')
    live.value = why
    emit('blocked', why)
    return
  }
  const from = String(props.columnOf(item) ?? '')
  if (to === from || to === NONE) return
  const col = props.columns.find((c) => String(c.value) === to)
  live.value = t('ui.kanban_moved', { card: props.label(item), column: col ? col.label : to })
  emit('move', { item, from, to })
}
/** The column a key or a button sends the card to (d = -1 left, +1 right); a card in "Без значения" goes to the first column with →. */
const aimOf = (item, d) => props.columns[props.columns.findIndex((c) => String(c.value) === String(props.columnOf(item) ?? '')) + d]
const hasSide = (item, d) => !!aimOf(item, d)
function go(item, d) {
  const next = aimOf(item, d)
  if (next) put(item, String(next.value))
}
function onCardKey(e, item) {
  if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
  e.preventDefault()
  go(item, e.key === 'ArrowRight' ? 1 : -1)
}

/* ---------- dragging ---------- */
const drag = reactive({ id: '', over: '' })
function onDragStart(e, item) {
  if (props.disabled || lockOf(item) !== true) { e.preventDefault(); return }
  drag.id = idOf(item)
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', drag.id)
}
function onColOver(e, col) {
  if (!drag.id || col.value === NONE) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
  drag.over = col.value
}
function onDrop(e, col) {
  if (!drag.id) return
  e.preventDefault()
  const item = props.items.find((i) => idOf(i) === drag.id)
  drag.id = ''
  drag.over = ''
  if (item && col.value !== NONE) put(item, col.value)
}
const onEnd = () => { drag.id = ''; drag.over = '' }
</script>

<template>
  <!-- a phone: Tabs (the tab per column) with the cards of the column in its TabPanel; from 768 px a plain row of columns (the same <section> in a <div>) -->
  <component
    :is="vp.phone ? Tabs : 'div'" class="kb" role="group" :aria-label="ariaLabel" v-bind="vp.phone ? { value: curTab, 'onUpdate:value': (v) => (tab = v) } : {}" @dragend="onEnd"
  >
    <TabList v-if="vp.phone" class="kb-tabs" :pt="{ tabList: { 'aria-label': ariaLabel } }">
      <Tab v-for="col in cols" :key="col.value" :value="col.value" class="kb-tab">
        <span class="kb-tl">{{ col.label }}</span><Badge :value="cards(col).length" severity="secondary" class="kb-n num" />
      </Tab>
    </TabList>
    <component :is="vp.phone ? TabPanels : 'div'" class="kb-cols">
      <component :is="vp.phone ? TabPanel : 'div'" v-for="col in cols" :key="col.value" :class="{ 'kb-slot': !vp.phone }" v-bind="vp.phone ? { value: col.value } : {}">
        <section
          :class="['kb-col', 'tone-' + (col.tone || col.value), { over: drag.over === col.value }]" :aria-label="`${col.label}: ${cards(col).length}`"
          @dragover="onColOver($event, col)" @dragleave="drag.over === col.value && !$event.currentTarget.contains($event.relatedTarget) && (drag.over = '')" @drop="onDrop($event, col)"
        >
          <header class="kb-h">
            <slot name="colhead" :column="col" :count="cards(col).length"><b>{{ col.label }}</b></slot>
            <Badge :value="cards(col).length" severity="secondary" class="kb-n num" />
          </header>
          <ul class="kb-l">
            <li
              v-for="item in cards(col)" :key="idOf(item)" :class="['kb-card', { dragging: drag.id === idOf(item), still: lockOf(item) !== true }]" :draggable="!disabled && lockOf(item) === true"
              @dragstart="onDragStart($event, item)" @keydown="onCardKey($event, item)"
            >
              <div class="kb-body"><slot name="card" :item="item" :column="col" /></div>
              <div v-if="!disabled && lockOf(item) === true && vp.phone" class="kb-mv kb-mv-ph">
                <Button size="small" variant="outlined" severity="secondary" :aria-label="t('ui.move_label', { name: label(item) })" aria-haspopup="menu" @click="openMove(item, $event)">
                  <Icon name="swap" size="s16" />{{ t('ui.kanban_move') }}
                </Button>
              </div>
              <div v-else-if="!disabled && lockOf(item) === true" class="kb-mv">
                <Button v-tooltip.bottom="tip(t('ui.kanban_back_title'))" variant="text" severity="secondary" size="small" :disabled="!hasSide(item, -1)" :aria-label="t('ui.kanban_back_label', { name: label(item) })" @click="go(item, -1)">
                  <Icon name="chevL" size="s14" />
                </Button>
                <Button v-tooltip.bottom="tip(t('ui.kanban_next_title'))" variant="text" severity="secondary" size="small" :disabled="!hasSide(item, 1)" :aria-label="t('ui.kanban_next_label', { name: label(item) })" @click="go(item, 1)">
                  <Icon name="chevR" size="s14" />
                </Button>
              </div>
            </li>
            <li v-if="!cards(col).length" class="kb-empty">{{ emptyText }}</li>
          </ul>
        </section>
      </component>
    </component>
    <ActionMenu ref="moveMenu" :model="moveModel" :label="t('ui.kanban_move_to')" />
    <div class="sr" role="status" aria-live="polite" aria-atomic="true">{{ live }}</div>
  </component>
</template>

<style scoped>
.kb { padding: 14px; overflow-x: auto; }
.kb-cols { display: flex; gap: 12px; align-items: flex-start; }
.kb-slot { display: contents; }
/* the Tabs and TabPanel of PrimeVue bring their own padding and ground: the board has its own */
.kb :deep(.p-tabpanels), .kb :deep(.p-tabpanel) { padding: 0; background: transparent; }
.kb-col { flex: 1 1 0; min-width: 250px; background: var(--sheet-2); border: 1px solid var(--hair); border-radius: var(--r-lg); padding: 8px; transition: border-color var(--dur), background var(--dur); }
.kb-col.over { border-color: var(--cy); background: var(--cy-50); }
.kb-h { display: flex; align-items: center; gap: 8px; padding: 4px 6px 8px; }
.kb-h b { font-weight: 650; }
.kb-h .kb-n { margin-left: auto; }
.kb-l { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; min-height: 48px; }
.kb-card { position: relative; background: #fff; border: 1px solid var(--hair); border-radius: var(--r); padding: 9px 10px 8px; cursor: grab; box-shadow: var(--sh-1); }
.kb-card:hover, .kb-card:focus-within { border-color: var(--ctl); box-shadow: var(--sh-2); }
.kb-card.still { cursor: default; }
.kb-card.dragging { opacity: .4; }
.kb-body { min-width: 0; }
.kb-mv { display: flex; justify-content: flex-end; gap: 2px; margin-top: 4px; opacity: 0; transition: opacity var(--dur); }
.kb-card:hover .kb-mv, .kb-card:focus-within .kb-mv { opacity: 1; }
.kb-mv .p-button { color: var(--ink-2); }
/* an arrow that cannot move any further stays quiet */
.kb-mv .p-button:disabled { color: var(--ink-3); }
.kb-empty { padding: 14px 8px; text-align: center; font-size: var(--t-sm); color: var(--ink-3); border: 1px dashed var(--hair); border-radius: var(--r); }
@media (hover: none) { .kb-mv { opacity: 1; } }
/* a phone: the column is the whole width of the card. Its parent is the TabPanel of PrimeVue, a flex child of .kb-cols: with align-items:flex-start it shrank to the width of its content (212 px) */
@media (max-width: 767px) { .kb-cols { flex-direction: column; align-items: stretch; } .kb-cols > :deep(*) { width: 100%; min-width: 0; } .kb-col { width: 100%; min-width: 0; } }
.kb-tabs { align-self: stretch; max-width: 100%; margin-bottom: 8px; }
.kb-tab { gap: 4px; min-height: 44px; padding: 0 4px; font-size: var(--t-sm); font-weight: 580; }
.kb-tab[aria-selected="true"] { font-weight: 650; }
.kb-tab .kb-n { margin-left: 0; flex: none; min-width: 18px; height: 18px; padding: 0 5px; font-size: 11px; }
.kb-tl { min-width: 0; }
.kb .kb-tabs .p-tablist-tab-list .kb-tab { display: inline-flex; flex-wrap: nowrap; align-items: center; }
/* every tab takes an equal share of the row and its label may wrap, so on 320 and 375 px all the columns are visible and one tap away (no scroll arrow over the last one);
   only a board with many columns shrinks the tabs to 72 px and scrolls. The long selector wins over a screen that styles every .p-tab inside it (RequestsView: flex:none, nowrap) */
.kb-tabs :deep(.p-tablist-tab-list) { width: 100%; }
.kb .kb-tabs .p-tablist-tab-list .kb-tab { flex: 1 1 0; min-width: 72px; justify-content: center; text-align: center; white-space: normal; line-height: 1.15; }
.kb-mv.kb-mv-ph { opacity: 1; justify-content: flex-start; margin-top: 8px; }
@media (max-width: 767px) {
  .kb { padding: 12px; }
  .kb-cols { gap: 10px; }
  .kb-card { cursor: default; }
  .kb-h { display: none; } /* the tab above names the column */
}
</style>
