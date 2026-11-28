<script setup>
// List of a collection: header, search + filters, table or cards, selection with bulk actions, row actions, metrics, pages, empty states.
// Everything the list knows about a collection comes from its schema (cfg): fields (columns, sortable, filter kind), actions, metrics, views, perPage. Nothing here names a collection.
// DATA: api.collections.query(col, { q, filter, sort, page, perPage }) — the database does the search, the filters, the sort and the pages — { items, total, facets, metrics }.
// STATE: the filters, the sort, the page size and the view are kept for the person on the server (list/useListState.js, api.prefs) and come back on the next visit.
// FILTERS (list/ListFilters.vue): the status (every collection) and each field the schema marks filterable. COLUMNS: the title (with one more line) and the fields the schema shows in the list;
// a column of a sortable field sorts on a click (none → ascending → descending → none: DataTable removableSort).
// ACTIONS (actions/useActions.js): Action::...->top() are buttons in the header, ->bulk() act on the ticked rows (a bar appears), ->row() are in the row menu; a modal with fields, a confirmation,
// the answer (message, reload, redirect, download) are handled there. The record page has the ->form() ones.
// VIEWS (list/listModel.js viewsOf): table, cards, calendar, kanban («Доска»), tree («Структура», every collection with tree()). The choice is kept per person with the other list state.
// Calendar, board and tree show ALL the records at once (no pages): the calendar stands them on the dates the view names (click a day = a new record on it, drag = new dates), the board cuts them by
// a select field (drag = the field changes), the tree nests them (drag = api.collections.tree). A change of a date or of the board's field is an ordinary update of the draft (hooks run),
// shown at once and taken back if the server refuses. The tree cannot be dragged while a search or a filter hides records.
// A sortable card list (cfg.sortable) also has «Изменить порядок»: a mode where cards are moved by the handle (mouse, finger, or the arrows of the keyboard on it), saved by api.collections.reorder.
// The list works in the CONTENT LANGUAGE (app.locale): rows describe that language's version (a record without one has status 'missing' and the fields of the main language).
// Records are always born in the main language (add / duplicate), the content language then switches to it; the order is the same in every language.
// On a site with 2+ languages every row shows a status chip per language (table: «RU ● Опубликован  EN ◌ Нет перевода», cards: the language on screen has the word, the others a dot),
// the status filter has «Без перевода на …», a row without a version opens the record in the «Версии ещё нет» state, and «Изменить порядок» keeps working on ALL records.
// A site with one language shows none of it.
// RIGHTS (area col:<key>): without «Править» there is no «Добавить», «Изменить порядок», «Дублировать» and the switch is off; without «Удалять» the row menu has no «Удалить»;
// a version that waits for publication wears a «Ждёт публикации» chip. Actions the person may not run are not sent by the server at all.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'
import { api } from '@/api/index.js'
import { PREVIEW, thumbUrl } from '@/utils/media.js'
import { app, can, refreshCounters, useLocaleGuard } from '@/stores/app.js'
import Avatar from 'primevue/avatar'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Checkbox from 'primevue/checkbox'
import Column from 'primevue/column'
import DataView from 'primevue/dataview'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import ToggleSwitch from 'primevue/toggleswitch'
import Toolbar from 'primevue/toolbar'
import Icon from '@/components/ui/Icon.vue'
import ActionMenu from '@/components/ui/ActionMenu.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import StatusChip from '@/components/ui/StatusChip.vue'
import { useSortableList } from '@/components/ui/useSortableList.js'
import { tip } from '@/primevue/tip.js'
import LangChips from './LangChips.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import AnySelect from './list/AnySelect.vue'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import ListFilters from './list/ListFilters.vue'
import FilterSheet from '@/components/ui/FilterSheet.vue'
import { vp } from '@/utils/viewport.js'
import ListMetrics from './list/ListMetrics.vue'
import ListPager from './list/ListPager.vue'
import CellValue from './list/CellValue.vue'
import ActionDialog from './actions/ActionDialog.vue'
import { useActions } from './actions/useActions.js'
import { useListState } from './list/useListState.js'
import { activeCount, columnsOf, filtersOf, sortKeysOf, VIEW_LABELS, viewConfig, viewsOf, WIDE_VIEWS } from './list/listModel.js'
import CalendarView from './list/CalendarView.vue'
import KanbanBoard from '@/components/ui/KanbanBoard.vue'
import SortableTree from '@/components/ui/SortableTree.vue'
import * as T from '@/components/ui/treeOps.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { useToast } from '@/components/ui/useToast.js'
import { fmtUpdated } from '@/utils/format.js'
import { htmlToText } from '@/utils/html.js'
import { isMain, isMulti, pathPrefix, withLang } from '@/utils/locales.js'
import { freshIds, labelsOf, countText, pickFields, statusOf, titleOf, toggleLabelOf, toggleNote, dataFields } from './labels.js'
import { cap, onLang, siteIn, toLang, up, verAcc } from '@/utils/langWords.js'
import { t } from '@/i18n/index.js'

const props = defineProps({ cfg: { type: Object, required: true } })
const LOC = app.locale
const COL = props.cfg.key
const router = useRouter()
const confirm = useConfirm()
const toast = useToast()
const L = computed(() => labelsOf(props.cfg.key))
const MULTI = isMulti() // language chips, the «Без перевода» filter and the notes below appear only on a site with 2+ languages
const IS_MAIN = isMain(app.locale)
const mainLang = computed(() => app.languages.main)

const canEdit = computed(() => can('col:' + props.cfg.key, 'edit'))
const canDelete = computed(() => can('col:' + props.cfg.key, 'delete'))
const canPublish = computed(() => can('col:' + props.cfg.key, 'publish'))
const awaitingOf = (r) => Object.values(r.locales || {}).some((v) => v && v.awaiting) || !!r.awaiting

/* ---------- what the person set: search, filters, sort, page, view ---------- */
const filters = filtersOf(props.cfg, MULTI && !IS_MAIN ? cap(t('collections.cl_filter_missing', { lang: toLang(app.locale) })) : '')
const ls = useListState(props.cfg, filters)
const { q, filter, sort, page, perPage, view } = ls
const views = viewsOf(props.cfg)
const isCards = computed(() => view.value === 'cards')
const wide = computed(() => WIDE_VIEWS.includes(view.value)) // calendar, board, tree: every record at once, no pager
const columns = computed(() => columnsOf(props.cfg))
const sortKeys = sortKeysOf(props.cfg)
const titleSortable = computed(() => sortKeys.includes(props.cfg.titleField))
const sortOptions = computed(() => {
  const own = dataFields(props.cfg).filter((f) => f.list && f.list.sortable)
  if (!own.length) return []
  return [
    ...own.flatMap((f) => [{ v: f.k, t: `${f.label} ↑` }, { v: '-' + f.k, t: `${f.label} ↓` }]),
    { v: '-updatedAt', t: t('collections.cl_sort_recent') },
  ]
})
// the sort select: on cards, and on a phone for the table too (a table card has no header to sort by)
const sortChoices = computed(() => {
  if (isCards.value) return sortOptions.value
  const out = [...(titleSortable.value ? [{ v: props.cfg.titleField, t: t('collections.cl_sort_title_asc') }, { v: '-' + props.cfg.titleField, t: t('collections.cl_sort_title_desc') }] : []), ...sortOptions.value]
  if (!out.some((o) => o.v === '-updatedAt')) out.push({ v: '-updatedAt', t: t('collections.cl_sort_recent') })
  return out
})
const searchPlaceholder = computed(() => {
  const names = (props.cfg.searchKeys || []).map((k) => (dataFields(props.cfg).find((f) => f.k === k) || {}).label).filter(Boolean)
  return names.length ? t('collections.cl_search_in', { fields: names.slice(0, 3).join(', ').toLowerCase() }) : t('collections.search')
})

const rows = ref([])
const total = ref(0)
const facets = ref({})
const metrics = ref([])
const counter = computed(() => app.collections.find((c) => c.key === COL))
const unfilteredTotal = ref(0)
const wholeTotal = computed(() => counter.value?.count ?? unfilteredTotal.value)
const translatedCount = computed(() => counter.value?.locales?.[LOC]?.count ?? Object.entries(facets.value.status || {}).filter(([status]) => status !== 'missing').reduce((n, [, count]) => n + count, 0))
const loaded = ref(false)
const loadError = ref('')
const refreshing = ref(false)
const adding = ref(false)
let seq = 0
let alive = true
let debounce = null
onBeforeUnmount(() => { alive = false; clearTimeout(debounce); window.removeEventListener('keydown', onKey) })

const nFilters = computed(() => activeCount(filter.value))
const filtered = computed(() => !!q.value.trim() || nFilters.value > 0)

// every record that matches for the views that have no pages; the tree wants the order of the site
async function queryAll(base) {
  const params = { ...base, page: 1, perPage: 200, ...(view.value === 'tree' ? { sort: 'position' } : {}) }
  const first = await api.collections.query(props.cfg.key, params)
  const records = new Map(first.items.map((row) => [row.id, row]))
  const pages = Math.ceil(first.total / first.perPage)
  let total = first.total
  for (let p = 2; p <= pages; p++) {
    const more = await api.collections.query(props.cfg.key, { ...params, page: p })
    total = Math.max(total, more.total)
    if (!more.items.length) break
    for (const row of more.items) records.set(row.id, row)
  }
  return { ...first, items: [...records.values()], total, page: 1, perPage: Math.max(1, records.size) }
}
async function load() {
  if (!alive) return
  const my = ++seq
  refreshing.value = true
  try {
    const base = { ...ls.params(), locale: LOC }
    const res = wide.value ? await queryAll(base) : await api.collections.query(props.cfg.key, base)
    if (!alive || my !== seq) return
    // a page that no longer exists (records were deleted, the filter narrowed): the last one
    const last = Math.max(1, Math.ceil(res.total / res.perPage))
    if (res.page > last && res.total > 0) { page.value = last; return }
    loadError.value = ''
    rows.value = res.items
    total.value = res.total
    facets.value = res.facets || {}
    metrics.value = res.metrics || []
    if (!filtered.value) unfilteredTotal.value = res.total
    // the ticks of rows that are gone (deleted, filtered out and not on this page) are dropped
    if (selected.value.size && res.total === 0) selected.value = new Set()
    loaded.value = true
  } catch (e) {
    if (!alive || my !== seq) return
    // a saved filter or sort the server no longer accepts (the schema changed): start clean instead of failing every visit
    if (e.status === 422 && (nFilters.value || sort.value)) {
      toast.error(t('collections.cl_filters_stale'))
      ls.state.filter = {}
      ls.state.sort = ''
      return
    }
    loaded.value = true
    loadError.value = e.message || t('collections.cl_load_failed')
  } finally {
    if (alive && my === seq) refreshing.value = false
  }
}
const schedule = (ms = 220) => { clearTimeout(debounce); debounce = setTimeout(load, ms) }
// any change of what the person set goes back to the first page (the page watcher then loads); on the first page it loads itself, after a short pause for typing
watch([q, filter, sort, perPage], () => {
  if (!ls.ready.value || reorder.on) return
  selected.value = new Set()
  if (page.value !== 1) { page.value = 1; return }
  schedule()
}, { deep: true })
watch(page, () => { if (ls.ready.value && !reorder.on) schedule(0) })
// another view: the pages differ (a calendar has none), so the list is read anew
watch(view, () => {
  if (!ls.ready.value || reorder.on) return
  clearSelection()
  if (page.value !== 1) page.value = 1
  else schedule(0)
})
onMounted(async () => {
  window.addEventListener('keydown', onKey)
  await ls.restore()
  if (alive) await load()
})

const sub = computed(() => {
  const n = countText(props.cfg.key, wholeTotal.value)
  // in another language: how many of them are there ("12 записей, на английском — 6")
  return `${MULTI && !IS_MAIN ? t('collections.cl_count_lang', { total: n, lang: onLang(app.locale), translated: translatedCount.value }) : n}. ${props.cfg.description}`
})
// the note next to «Добавить»: where the new record is born (in the main language, whatever language is on screen)
const addNote = computed(() => (IS_MAIN
  ? t('collections.cl_add_note_main', { lang: onLang(mainLang.value) })
  : t('collections.cl_add_note_other', { lang: onLang(mainLang.value), version: up(verAcc(app.locale)) })))

function resetFilters() { ls.reset() }
// sort is a string '-field' for the server; DataTable has sortField + sortOrder (removableSort gives the cycle none → ascending → descending → none)
const sortField = computed(() => sort.value.replace(/^-/, '') || null)
const sortOrder = computed(() => (sort.value ? (sort.value[0] === '-' ? -1 : 1) : null))
function onSort(e) {
  const next = !e.sortField || !e.sortOrder ? '' : (e.sortOrder < 0 ? '-' : '') + e.sortField
  if (next !== sort.value) sort.value = next
}
const sortOptionsList = computed(() => [{ value: '', label: props.cfg.sortable ? t('collections.cl_sort_site') : t('collections.cl_sort_default') }, ...sortChoices.value.map((o) => ({ value: o.v, label: o.t }))])
const viewOptions = computed(() => views.map((v) => ({ value: v, label: VIEW_LABELS[v] || v })))
// SelectButton clears the choice when the chosen button is pressed again, and announces the same pick twice: the view stays
const pickView = (v) => { if (v && v !== view.value) view.value = v }

/* ---------- selection and actions ---------- */
const selected = ref(new Set())
const bulkActions = computed(() => actions.at('bulk'))
const hasBulk = computed(() => bulkActions.value.length > 0)
const topActions = computed(() => actions.at('top'))
const rowActions = computed(() => actions.at('row'))
const pageIds = computed(() => rows.value.map((r) => r.id))
function tick(id, on) {
  if (selected.value.has(id) === !!on) return // Checkbox announces the value it already has: nothing changes
  const next = new Set(selected.value)
  if (on) next.add(id)
  else next.delete(id)
  selected.value = next
}
// the bridge between the ticks of the table and our Set: our `selected` is a Set of ids that lives between the pages (it is dropped when the search, the filters, the sort or the page size change);
// the table only knows the rows of this page. The table's answer is merged: the ticks of the other pages stay, the ticks of this page are replaced.
const pageAllPicked = computed(() => rows.value.length > 0 && rows.value.every((r) => selected.value.has(r.id)))
const pageSomePicked = computed(() => rows.value.some((r) => selected.value.has(r.id)))
// the tick in the header: every record of this page on or off (the cells have their own named checkboxes: «Выбрать: {title}», «Выбрать все записи на странице»)
const togglePage = (on) => { if (on === pageAllPicked.value) return; onSelection(on ? rows.value : []) }
function onSelection(list) {
  const next = new Set(selected.value)
  pageIds.value.forEach((id) => next.delete(id))
  list.forEach((r) => next.add(r.id))
  selected.value = next
}
const clearSelection = () => { selected.value = new Set() }
const actions = useActions(() => props.cfg, {
  onDone: async () => { clearSelection(); await load() },
  rowsOf: (ids) => rows.value.filter((r) => ids.includes(r.id)),
})
const runBulk = (a) => actions.start(a, [...selected.value])
const iconOf = (a) => a.icon || (a.danger ? 'trash' : '')

/* ---------- row helpers ---------- */
const subLine = (r) => {
  const f = props.cfg.subField
  if (!f) return ''
  const field = dataFields(props.cfg).find((x) => x.k === f)
  if (field && field.t === 'text' && field.inputType === 'date') return '' // the date is a column, not a caption
  const v = field && field.rich ? htmlToText(r[f]).replace(/\n+/g, ' ') : String(r[f] || '') // a description is HTML: the list shows its text
  // an address field (slug) has no language prefix of its own: its address on the site is prefix + «/» + slug (a row without a version shows the main language's)
  return f === 'slug' ? (r.translated ? pathPrefix(app.locale) : '') + (props.cfg.slugPrefix || '') + v : v
}
const thumbOf = (r) => {
  const v = props.cfg.thumbField && r[props.cfg.thumbField]
  return v && v.src ? v : null
}
const openPath = (r) => `/collections/${props.cfg.key}/${r.id}`
const open = (r) => router.push(openPath(r))
const onRowClick = ({ originalEvent, data }) => onRow(originalEvent, data)
const rowClass = (r) => ['click', !r.translated ? 'cl-off' : '', selected.value.has(r.id) ? 'cl-picked' : ''].filter(Boolean).join(' ')
function onRow(e, r) {
  if (e.target.closest('a,button,label,input,select,textarea,.p-checkbox,.p-toggleswitch')) return
  open(r)
}

/* ---------- create / duplicate / delete ---------- */
// a new record starts empty: required texts stay blank (the form asks for them), the title gets a working name where the site needs one
function initialData() {
  const o = {}
  dataFields(props.cfg).forEach((f) => { if (f.req && (f.t === 'text' || f.t === 'textarea')) o[f.k] = '' })
  o[props.cfg.titleField] = L.value.newTitle
  return o
}
// `extra` = more fields of the new record (a calendar day, the parent record of a tree)
async function add(extra = {}) {
  if (adding.value) return
  adding.value = true
  try {
    const rec = await api.collections.create(props.cfg.key, { ...initialData(), ...extra })
    refreshCounters()
    if (!IS_MAIN) toast.show(t('collections.cl_created_other', { lang: onLang(mainLang.value), version: up(verAcc(app.locale)) }))
    router.push(withLang(openPath(rec) + '?new=1', app.languages.main))
  } catch (e) {
    toast.error(e.message || t('collections.cl_create_failed'))
  } finally {
    adding.value = false
  }
}
async function duplicate(r) {
  try {
    // the copy is a new record: it is born in the main language, so it is made from the main language version (translations are not copied)
    const { item } = await api.collections.get(props.cfg.key, r.id, mainLang.value)
    const data = freshIds(pickFields(props.cfg, item))
    const tf = dataFields(props.cfg).find((f) => f.k === props.cfg.titleField)
    const base = String(data[props.cfg.titleField] || '').trim()
    const copy = base ? `${base} (копия)` : '' // i18n-ignore: the title is content of the site, not a label of the admin
    data[props.cfg.titleField] = tf && tf.max ? copy.slice(0, tf.max) : copy
    const rec = await api.collections.create(props.cfg.key, data)
    refreshCounters()
    toast.show(MULTI ? t('collections.cl_copied_multi', { lang: onLang(mainLang.value) }) : t('collections.cl_copied'))
    router.push(withLang(openPath(rec) + '?new=1', app.languages.main))
  } catch (e) {
    toast.error(e.message || t('collections.cl_copy_failed'))
  }
}
async function remove(r) {
  // the whole record goes with all its translations: say which ones
  const names = app.languages.list.filter((l) => !isMain(l.code) && r.locales && r.locales[l.code]).map((l) => l.name)
  const ok = await confirm({
    title: t('collections.delete_title', { title: titleOf(props.cfg, r) }),
    message: names.length ? t('collections.delete_message_translations', { langs: names.join(', ') }) : L.value.delMsg,
    confirmLabel: t('collections.delete'), danger: true,
  })
  if (!ok) return
  try {
    await api.collections.remove(props.cfg.key, r.id)
    tick(r.id, false)
    await Promise.all([load(), refreshCounters()])
    toast.show(t('collections.deleted'))
  } catch (e) {
    toast.error(e.message || t('collections.delete_failed'))
  }
}

/* ---------- the row switch of the collection (cfg.toggleField, named by toggleLabelOf): a draft change, goes live on publish ---------- */
const toggleName = computed(() => toggleLabelOf(props.cfg))
// ToggleSwitch keeps its own copy of the value and changes it before the server answers (SPEC 4.7 K-2): a local model per row, put back by hand when the save is refused
const toggleVal = reactive({})
watch(rows, (list) => { for (const r of list) toggleVal[r.id] = !!r[props.cfg.toggleField] }, { immediate: true })
async function toggle(r, val) {
  const field = props.cfg.toggleField
  val = !!val
  if (val === !!r[field] && toggleVal[r.id] === val) return // the same value again: nothing changes
  toggleVal[r.id] = val
  const patch = async (v) => { await api.collections.update(COL, r.id, { [field]: v }, LOC); await load(); refreshCounters() }
  try {
    await patch(val)
    toast.show(toggleNote(titleOf(props.cfg, r), toggleName.value, val), {
      undo: () => patch(!val).catch((e) => toast.error(e.message)), undoLabel: t('collections.undo'),
    })
  } catch (e) {
    toggleVal[r.id] = !val
    toast.error(e.message || t('collections.cl_toggle_failed'))
  }
}

/* ---------- calendar, board, tree ---------- */
const calCfg = computed(() => viewConfig(props.cfg, 'calendar'))
const kanCfg = computed(() => viewConfig(props.cfg, 'kanban'))
const wideBusy = ref(false)
const moveRule = (r) => (!canEdit.value ? t('collections.cl_cannot_edit') : !r.translated ? t('collections.cl_translate_first', { lang: onLang(app.locale) }) : true)
const dateField = (key) => dataFields(props.cfg).find((f) => f.k === key)
const dateValue = (key, day) => (dateField(key) && dateField(key).inputType === 'datetime-local' ? `${day}T09:00` : day)

// an ordinary update of the draft; the row changes on screen at once and goes back when the server says no
async function patchRow(r, patch, done) {
  const before = rows.value
  rows.value = rows.value.map((x) => (x.id === r.id ? { ...x, ...patch } : x))
  wideBusy.value = true
  try {
    await api.collections.update(COL, r.id, patch, LOC)
    await load()
    refreshCounters()
    const live = r.status === 'published'
    const back = Object.fromEntries(Object.keys(patch).map((k) => [k, r[k]]))
    toast.show(live ? t('collections.cl_done_live', { done: done(r) }) : done(r), { undo: () => patchRow(r, back, () => t('collections.cl_reverted')).catch(() => {}), undoLabel: t('collections.undo') })
  } catch (e) {
    if (alive) { rows.value = before; toast.error(e.message || t('collections.cl_save_failed')) }
  } finally {
    wideBusy.value = false
  }
}
async function calCreate(day) {
  const c = calCfg.value
  if (!c) return
  await add({ [c.start]: dateValue(c.start, day), ...(c.end ? { [c.end]: dateValue(c.end, day) } : {}) })
}
function calMove({ row, start, end }) {
  const c = calCfg.value
  patchRow(row, { [c.start]: start, ...(c.end && end !== undefined ? { [c.end]: end } : {}) }, (r) => t('collections.cl_dates_changed', { title: titleOf(props.cfg, r) }))
}
const kanColumns = computed(() => (kanCfg.value ? kanCfg.value.columns.map(([value, label]) => ({ value, label })) : []))
const kanLabel = (value) => (kanColumns.value.find((c) => String(c.value) === String(value)) || {}).label || value
function kanMove({ item, to }) {
  patchRow(item, { [kanCfg.value.field]: to }, (r) => t('collections.cl_moved_to', { title: titleOf(props.cfg, r), column: kanLabel(to) }))
}

const treeNodes = computed(() => T.nest(rows.value))
const incomplete = computed(() => wide.value && rows.value.length < total.value)
const treeIncomplete = computed(() => {
  const ids = new Set(rows.value.map((row) => row.id))
  return incomplete.value || rows.value.some((row) => row.parentId && !ids.has(row.parentId))
})
const treeOff = computed(() => !canEdit.value || filtered.value || wideBusy.value || treeIncomplete.value || !!loadError.value)
async function treeMove(ev) {
  if (treeOff.value) return
  const before = treeNodes.value
  wideBusy.value = true
  try {
    await api.collections.tree(props.cfg.key, T.payload(ev.nodes, ev.groups))
    await load()
    const title = titleOf(props.cfg, ev.node)
    toast.show(ev.to.parentId === ev.from.parentId ? t('collections.cl_tree_position', { title, position: ev.to.index + 1 }) : ev.to.parentId ? t('collections.cl_tree_nested', { title }) : t('collections.cl_tree_top', { title }), {
      undoLabel: t('collections.undo'),
      undo: async () => { try { await api.collections.tree(props.cfg.key, T.payload(before, ev.groups)); await load() } catch (e) { toast.error(e.message) } },
    })
  } catch (e) {
    toast.error(e.message || t('collections.cl_move_failed'))
    await load()
  } finally {
    wideBusy.value = false
  }
}
const kidsCount = (n) => (n.children || []).length

/* ---------- reorder mode (cfg.sortable): the order of the list is the order on the site ---------- */
const reorder = reactive({ on: false, busy: false, saving: false, list: [], start: [], orig: [], live: '' })
// the new order goes live at once (no draft), so it needs «Публиковать», not only «Править»
const orderable = computed(() => !!props.cfg.sortable && isCards.value && loaded.value && wholeTotal.value > 1)
const canReorder = computed(() => canEdit.value && canPublish.value && orderable.value)
const cards = computed(() => (reorder.on ? sorter.rows.value : rows.value))
const dirty = computed(() => reorder.list.some((r, i) => r.id !== reorder.start[i]))
let pendingOrder = null
async function mayLeaveOrder() {
  if (pendingOrder) await pendingOrder
  if (!dirty.value) return true
  return confirm({ title: t('settings.leave_title'), message: t('collections.cl_order_leave_message'), confirmLabel: t('settings.leave_confirm'), cancelLabel: t('settings.stay'), danger: true })
}
useLocaleGuard(mayLeaveOrder)
onBeforeRouteLeave(mayLeaveOrder)
onBeforeRouteUpdate((to, from) => to.params.col === from.params.col ? true : mayLeaveOrder())
const gridEl = ref(null)
const reorderBtn = ref(null)
const reorderNote = computed(() => {
  if (!MULTI) return t('collections.cl_reorder_note', { note: L.value.orderNote })
  if (!IS_MAIN && reorder.list.some((r) => !r.translated)) return t('collections.cl_reorder_note_hidden', { note: L.value.orderNote, site: siteIn(app.locale) })
  return t('collections.cl_reorder_note_multi', { note: L.value.orderNote })
})

async function startReorder() {
  if (reorder.on || reorder.busy || !canReorder.value) return
  reorder.busy = true
  try {
    const all = await api.collections.list(props.cfg.key, { locale: LOC }) // the whole list, whatever the search and the filter were
    if (!alive) return
    if (all.length < 2) { load(); return }
    rowMenu.value?.hide()
    clearTimeout(debounce)
    clearSelection()
    // the filters stay as the person set them (they are kept on the server and come back after the mode): the mode just shows all the records
    Object.assign(reorder, { on: true, list: all, start: all.map((r) => r.id), orig: all, live: t('collections.cl_reorder_live', { count: all.length }) })
    await nextTick()
    focusHandle(all[0].id)
  } catch (e) {
    if (alive) toast.error(e.message || t('collections.cl_reorder_open_failed'))
  } finally {
    reorder.busy = false
  }
}
// leave the mode and show `list` at once (the new order after saving, the old one after «Отмена»); a quiet reload follows
function leaveReorder(list) {
  rows.value = filtered.value ? rows.value : list.slice(0, perPage.value)
  Object.assign(reorder, { on: false, list: [], start: [], orig: [], live: '' })
  load()
  nextTick(() => { reorderBtn.value?.$el?.focus() })
}
const cancelReorder = () => { if (reorder.on && !reorder.saving) leaveReorder(reorder.orig) }
function onKey(e) {
  if (e.key === 'Escape' && reorder.on && !reorder.saving && !sorter.isDragging.value && !e.defaultPrevented) cancelReorder()
}
function saveReorder() {
  if (!reorder.on || !dirty.value || reorder.saving) return pendingOrder
  pendingOrder = commitOrder().finally(() => { pendingOrder = null })
  return pendingOrder
}
async function commitOrder() {
  const prev = [...reorder.start]
  reorder.saving = true
  try {
    await api.collections.reorder(props.cfg.key, reorder.list.map((r) => r.id))
    if (!alive) return
    leaveReorder(reorder.list)
    toast.show(t('collections.cl_order_saved'), { undo: () => restoreOrder(prev), undoLabel: t('collections.undo') })
  } catch (e) {
    if (alive) toast.error(e.message || t('collections.cl_order_save_failed'))
  } finally {
    reorder.saving = false
  }
}
async function restoreOrder(ids) {
  try {
    await api.collections.reorder(props.cfg.key, ids)
    if (reorder.on) {
      // the undo came while a new reorder mode is open: drop that mode (its starting order is stale now) and show the restored list
      const all = await api.collections.list(props.cfg.key, { locale: LOC })
      if (!alive) return
      leaveReorder(all)
    } else {
      await load()
    }
    if (alive) toast.show(t('collections.cl_order_restored'))
  } catch (e) {
    toast.error(e.message || t('collections.cl_order_restore_failed'))
  }
}

// moving: `to` is the final index of the card. The handle (useSortableList: mouse, finger, the arrows / Home / End of the keyboard on it, Escape takes back a keyboard move or a drag) calls place()
function place(from, to) {
  if (reorder.saving || from === to || from < 0 || to < 0 || to >= reorder.list.length) return false
  const list = [...reorder.list]
  const [item] = list.splice(from, 1)
  list.splice(to, 0, item)
  reorder.list = list
  reorder.live = t('collections.cl_moved_to_position', { title: titleOf(props.cfg, item), position: to + 1, total: list.length })
  return true
}
// the handle that has the focus keeps it when the card moves in the DOM (the composable's own rule: the owner gives the focus back in nextTick)
function focusHandle(id) {
  const slot = gridEl.value && gridEl.value.querySelector(`[data-id="${CSS.escape(String(id))}"]`)
  const handle = slot && slot.querySelector('[data-sort-handle]')
  if (handle) handle.focus()
}
const sorter = useSortableList({
  items: () => reorder.list,
  keyOf: (r) => r.id,
  labelOf: (r) => titleOf(props.cfg, r),
  onChange: (next) => {
    if (reorder.saving) return
    const holder = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-id]')
    // one card moved (the handle moves one at a time, a drag ends with one move): find where from and where to, so the move is announced like any other (place)
    const cur = reorder.list
    const i = cur.findIndex((r, k) => r.id !== next[k].id)
    let j = cur.length - 1
    while (j > i && cur[j].id === next[j].id) j--
    if (i < 0 || !place(next[i].id === cur[j].id ? j : i, next[i].id === cur[j].id ? i : j)) reorder.list = next
    if (holder) nextTick(() => focusHandle(holder.dataset.id))
  },
})
const reorderLive = computed(() => sorter.liveMessage.value || reorder.live)

/* ---------- row menu: one ActionMenu for the whole list (a sheet from the bottom on a phone, SPEC 2.1) ---------- */
const rowMenu = ref(null)
const menu = ref({ open: false, row: null })
function openMenu(r, ev) {
  menu.value = { ...menu.value, row: r }
  nextTick(() => rowMenu.value?.toggle(ev))
}
const menuItems = computed(() => {
  const r = menu.value.row
  if (!r) return []
  const items = [
    { label: !canEdit.value ? t('collections.cl_menu_view') : !r.translated ? t('collections.cl_menu_add_translation') : t('collections.cl_menu_open'), icon: !canEdit.value ? 'eye' : !r.translated ? 'globe' : 'edit', command: () => open(r) },
  ]
  if (canEdit.value) items.push({ label: t('collections.cl_menu_duplicate'), icon: 'copy', command: () => duplicate(r) })
  if (rowActions.value.length) {
    items.push({ separator: true })
    for (const a of rowActions.value) items.push({ label: a.label, icon: iconOf(a) || 'chevR', class: a.danger ? 'itk-danger' : undefined, command: () => actions.start(a, [r.id]) })
  }
  if (canDelete.value) {
    items.push({ separator: true })
    items.push({ label: t('collections.delete'), icon: 'trash', class: 'itk-danger', command: () => remove(r) })
  }
  return items
})
const isOpenFor = (r) => menu.value.open && !!menu.value.row && menu.value.row.id === r.id
</script>

<template>
  <div class="page">
    <div class="page-h">
      <div>
        <h1>{{ cfg.title }}</h1>
        <p class="sub">{{ loaded ? sub : cfg.description }}</p>
      </div>
      <div v-if="!reorder.on" class="actions">
        <Button
          v-for="a in topActions" :key="a.key" variant="outlined" :severity="a.danger ? 'danger' : 'secondary'" :loading="actions.busy.value === a.key" :label="a.label" @click="actions.start(a)"
        ><template v-if="iconOf(a)" #icon><Icon :name="iconOf(a)" size="s16" /></template></Button>
        <Button v-if="canEdit" as="router-link" :to="{ path: '/trash', query: { kind: 'item', key: cfg.key } }" variant="outlined" severity="secondary" :label="t('collections.cl_trash')"><template #icon><Icon name="trash" size="s16" /></template></Button>
        <Button v-if="canReorder" ref="reorderBtn" variant="outlined" severity="secondary" :loading="reorder.busy" :label="t('collections.cl_reorder')" @click="startReorder"><template #icon><Icon name="grip" size="s16" /></template></Button>
        <div v-if="canEdit" class="cl-add">
          <Button class="act-main" :loading="adding" :label="cfg.newLabel" @click="add()"><template #icon><Icon name="plus" size="s16" /></template></Button>
          <span v-if="MULTI" class="cl-addnote">{{ addNote }}</span>
        </div>
      </div>
    </div>

    <ListMetrics v-if="!reorder.on" :metrics="metrics" />

    <!-- reorder mode: sticky, so «Сохранить порядок» is at hand however far the list is scrolled -->
    <Toolbar v-if="reorder.on" class="cl-rbar" role="region" :aria-label="t('collections.cl_reorder_region')">
      <template #start><Icon name="grip" size="s20" /><p>{{ reorderNote }}</p></template>
      <template #end>
        <Button variant="outlined" severity="secondary" :disabled="reorder.saving" :label="t('collections.cl_cancel')" @click="cancelReorder" />
        <Button :loading="reorder.saving" :disabled="!dirty" :label="t('collections.cl_reorder_save')" @click="saveReorder" />
      </template>
    </Toolbar>
    <div class="sr" role="status" aria-live="polite" aria-atomic="true">{{ reorderLive }}</div>

    <!-- ticked rows: the bulk actions of the schema -->
    <Toolbar v-if="selected.size && !reorder.on" class="cl-sel" role="region" :aria-label="t('collections.cl_selected_region')">
      <template #start><b class="num">{{ t('collections.cl_selected', { count: selected.size }) }}</b></template>
      <template #end>
        <Button
          v-for="a in bulkActions" :key="a.key" size="small" variant="outlined" :severity="a.danger ? 'danger' : 'secondary'" :loading="actions.busy.value === a.key" :label="a.label" @click="runBulk(a)"
        ><template v-if="iconOf(a)" #icon><Icon :name="iconOf(a)" size="s14" /></template></Button>
        <Button class="cl-sel-x" variant="text" size="small" :label="t('collections.cl_clear_selection')" @click="clearSelection" />
      </template>
    </Toolbar>

    <Card class="cl-sheet">
      <template #content>
        <div v-if="!loaded" class="cl-pad"><div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(6)" :key="r.key" :width="r.width" :height="r.height" /></div></div>

        <!-- nothing in the collection yet -->
        <EmptyState v-else-if="!loadError && !total && !filtered" :icon="cfg.icon" :title="cfg.empty.title" :text="canEdit ? cfg.empty.text : t('collections.cl_no_records')">
          <Button v-if="canEdit" :loading="adding" :label="cfg.newLabel" @click="add()"><template #icon><Icon name="plus" size="s16" /></template></Button>
          <p v-if="MULTI && canEdit" class="cl-addnote c">{{ addNote }}</p>
        </EmptyState>

        <template v-else>
          <div v-if="!reorder.on" class="cl-bar">
            <div class="cl-qi cl-qsearch">
              <label class="lf-l" for="cl-q">{{ t('collections.search') }}</label>
              <IconField>
                <InputIcon><Icon name="search" size="s16" /></InputIcon>
                <InputText id="cl-q" v-model="q" type="search" :placeholder="searchPlaceholder" autocomplete="off" />
              </IconField>
            </div>
            <FilterSheet :count="nFilters" @reset="resetFilters">
              <ListFilters v-model:filter="filter" :filters="filters" :facets="facets" />
              <div v-if="(isCards || vp.phone) && sortChoices.length" class="cl-qi">
                <span id="cl-sort_l" class="lf-l">{{ t('collections.cl_sort_label') }}</span>
                <AnySelect class="cl-sortbox" :model-value="sort" :options="sortOptionsList" label-id="cl-sort" aria-labelledby="cl-sort_l" @update:model-value="sort = $event" />
              </div>
            </FilterSheet>
            <Button v-if="filtered" class="cl-reset" variant="text" size="small" :label="t('collections.cl_reset')" @click="resetFilters"><template #icon><Icon name="x" size="s14" /></template></Button>
            <SelectButton
              v-if="views.length > 1" class="cl-viewbox" :model-value="view" :options="viewOptions" option-label="label" option-value="value" :allow-empty="false" :aria-label="t('collections.cl_views_label')"
              @update:model-value="pickView"
            />
            <span v-if="filtered" class="grow num">{{ t('collections.cl_found', { total, whole: wholeTotal }) }}</span>
            <span v-else-if="orderable && L.orderHint" class="grow">{{ L.orderHint }}</span>
          </div>

          <div v-if="loadError" class="cl-pad"><Message severity="error" :closable="false">{{ loadError }} <Button size="small" :disabled="refreshing" :label="t('settings.retry')" @click="load" /></Message></div>
          <template v-else>
            <Message
              v-if="incomplete || (view === 'tree' && treeIncomplete)" class="cl-warn" severity="warn" :closable="false" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }"
            >{{ t(view === 'tree' ? 'collections.cl_tree_incomplete' : 'collections.cl_incomplete', { loaded: rows.length, total }) }} <Button size="small" variant="outlined" severity="secondary" :disabled="refreshing" :label="t('ui.retry')" @click="load" /></Message>

            <!-- the key to the short chips of the cards (the table spells the words out) -->
            <div v-if="MULTI && isCards && !reorder.on && rows.length" class="cl-key">
              <span class="cl-k pub"><i />{{ t('collections.cl_key_published') }}</span><span class="cl-k chg"><i />{{ t('collections.cl_key_changed') }}</span><span class="cl-k off"><i />{{ t('collections.cl_key_missing') }}</span>
            </div>

            <EmptyState v-if="!reorder.on && !rows.length && !incomplete" icon="search" :title="t('collections.cl_nothing_title')" :text="t('collections.cl_nothing_text')">
              <Button variant="outlined" severity="secondary" :label="t('collections.cl_reset_filters')" @click="resetFilters" />
            </EmptyState>

            <!-- calendar -->
            <CalendarView
              v-else-if="view === 'calendar' && calCfg" :rows="rows" :start="calCfg.start" :end="calCfg.end" :title-of="(r) => titleOf(cfg, r)" :href-of="openPath" :editable="canEdit" :busy="wideBusy"
              :can-move="moveRule" :class="{ 'cl-busy': refreshing }" @create="calCreate" @move="calMove" @blocked="toast.error"
            />

            <!-- board -->
            <KanbanBoard
              v-else-if="view === 'kanban' && kanCfg" :columns="kanColumns" :items="rows" :column-of="(r) => r[kanCfg.field]" :label="(r) => titleOf(cfg, r)" :can-move="moveRule" :disabled="wideBusy"
              :aria-label="t('collections.cl_board_label', { title: cfg.title })" :class="{ 'cl-busy': refreshing }" @move="kanMove" @blocked="toast.error"
            >
              <template #card="{ item }">
                <router-link class="cl-link kb-t" :to="openPath(item)">{{ titleOf(cfg, item) }}</router-link>
                <div v-if="subLine(item)" class="url cl-sub">{{ subLine(item) }}</div>
                <div class="kb-s"><LangChips v-if="MULTI" :cfg="cfg" :row="item" compact /><StatusChip v-else v-bind="statusOf(cfg, item)" /></div>
              </template>
            </KanbanBoard>

            <!-- tree -->
            <div v-else-if="view === 'tree'" :class="['cl-tree', { 'cl-busy': refreshing }]">
              <Message v-if="canEdit" class="cl-treenote" severity="info" variant="simple" :closable="false">
                <template #icon><Icon name="info" size="s16" /></template>{{ filtered ? t('collections.cl_tree_note_filtered') : t('collections.cl_tree_note') }}
              </Message>
              <SortableTree :nodes="treeNodes" :disabled="treeOff" :label="(n) => titleOf(cfg, n)" :aria-label="t('collections.cl_tree_label', { title: cfg.title })" @move="treeMove" @invalid="toast.error">
                <template #default="{ node }">
                  <div class="cl-tn">
                    <router-link class="cl-link" :to="openPath(node)">{{ titleOf(cfg, node) }}</router-link>
                    <span v-if="subLine(node)" class="muted cl-tsub">{{ subLine(node) }}</span>
                    <span v-if="kidsCount(node)" class="muted cl-tk" v-tooltip.top="tip(t('collections.cl_nested_count', { count: kidsCount(node) }))">{{ kidsCount(node) }}</span>
                    <span class="cl-ts"><LangChips v-if="MULTI" :cfg="cfg" :row="node" compact /><StatusChip v-else v-bind="statusOf(cfg, node)" /></span>
                  </div>
                </template>
                <template #actions="{ node }">
                  <Button
                    v-if="canEdit" variant="text" severity="secondary" size="small" :aria-label="t('collections.cl_add_nested_to', { title: titleOf(cfg, node) })" v-tooltip.top="tip(t('collections.cl_add_nested'))"
                    @click="add({ parentId: node.id })"
                  ><template #icon><Icon name="plus" size="s16" /></template></Button>
                  <Button
                    class="cl-more" variant="text" severity="secondary" size="small" :aria-label="t('collections.cl_actions_of', { title: titleOf(cfg, node) })" aria-haspopup="menu" :aria-expanded="isOpenFor(node)"
                    @click.stop="openMenu(node, $event)"
                  ><template #icon><Icon name="more" /></template></Button>
                </template>
              </SortableTree>
            </div>

            <!-- table: DataTable from 768 px, a list of cards on a phone (AdaptiveTable) -->
            <AdaptiveTable
              v-else-if="!isCards" :class="['cl-t', { 'cl-busy': refreshing }]" :value="rows" data-key="id" lazy :loading="refreshing" :sort-field="sortField" :sort-order="sortOrder" removable-sort
              :row-class="rowClass" @sort="onSort" @row-click="onRowClick"
            >
              <Column v-if="hasBulk" header-class="c-ck" body-class="c-ck">
                <template #header>
                  <Checkbox binary :model-value="pageAllPicked" :indeterminate="pageSomePicked && !pageAllPicked" :aria-label="t('collections.cl_select_page')" @update:model-value="togglePage" />
                </template>
                <template #body="{ data: r }">
                  <Checkbox binary :model-value="selected.has(r.id)" :aria-label="t('collections.cl_select_one', { title: titleOf(cfg, r) })" @update:model-value="tick(r.id, $event)" />
                </template>
              </Column>
              <Column v-if="cfg.thumbField" header-class="c-th" body-class="c-th">
                <template #header><span class="sr">{{ t('collections.cl_col_thumb') }}</span></template>
                <template #body="{ data: r }">
                  <img v-if="thumbOf(r)" class="thumb" :src="thumbUrl(thumbOf(r).src)" alt="" :style="{ objectFit: L.fit, background: '#fff' }">
                  <Avatar v-else shape="square" class="thumb cl-nophoto"><Icon name="image" size="s16" /></Avatar>
                </template>
              </Column>
              <Column :field="cfg.titleField" :header="t('collections.cl_col_title')" :sortable="titleSortable" body-class="c-name">
                <template #body="{ data: r }">
                  <router-link class="t-title cl-link" :to="openPath(r)">{{ titleOf(cfg, r) }}</router-link>
                  <div v-if="subLine(r)" class="url cl-sub">{{ subLine(r) }}</div>
                </template>
              </Column>
              <Column
                v-for="f in columns" :key="f.k" :field="f.k" :header="f.label" :sortable="!!(f.list && f.list.sortable)" :style="f.list && f.list.width ? { width: f.list.width + 'px' } : undefined"
                :header-class="['c-x', f.t === 'number' ? 'c-num' : '']" :body-class="['c-x', f.t === 'number' ? 'c-num num' : '']"
              ><template #body="{ data: r }"><CellValue :field="f" :value="r[f.k]" /></template></Column>
              <Column v-if="cfg.toggleField" :header="toggleName" header-class="c-tg" body-class="c-tg">
                <template #body="{ data: r }">
                  <span v-tooltip.top="tip(r.translated ? '' : t('collections.cl_translate_first_title'))" class="cl-tgw">
                    <ToggleSwitch :model-value="!!toggleVal[r.id]" :input-id="'tg-' + r.id" :disabled="!r.translated || !canEdit" :aria-label="`${toggleName}: ${titleOf(cfg, r)}`" @update:model-value="(v) => toggle(r, v)" />
                  </span>
                </template>
              </Column>
              <Column :field="!MULTI ? 'status' : undefined" :header="MULTI ? t('collections.cl_col_languages') : t('collections.cl_col_status')" :sortable="!MULTI" :body-class="MULTI ? 'c-lg' : ''">
                <template #body="{ data: r }">
                  <LangChips v-if="MULTI" :cfg="cfg" :row="r" :compact="app.languages.list.length > 2" /><StatusChip v-else v-bind="statusOf(cfg, r)" /><Tag v-if="awaitingOf(r)" class="cl-wait" severity="warn" :value="t('collections.awaiting')" />
                </template>
              </Column>
              <Column field="updatedAt" :header="t('collections.cl_col_updated')" sortable header-class="c-up" body-class="muted num c-up">
                <template #body="{ data: r }">{{ r.translated ? fmtUpdated(r.updatedAt) : '—' }}</template>
              </Column>
              <Column header-class="c-ac" body-class="c-ac">
                <template #header><span class="sr">{{ t('collections.cl_col_actions') }}</span></template>
                <template #body="{ data: r }">
                  <Button
                    class="cl-more" variant="text" severity="secondary" size="small" :aria-label="t('collections.cl_actions_of', { title: titleOf(cfg, r) })" aria-haspopup="menu" :aria-expanded="isOpenFor(r)"
                    @click.stop="openMenu(r, $event)"
                  ><template #icon><Icon name="more" /></template></Button>
                </template>
              </Column>
              <template #card="{ data: r }">
                <div :class="['cl-pc', { 'cl-off': !r.translated, 'cl-picked': selected.has(r.id) }]" @click="onRow($event, r)">
                  <Checkbox
                    v-if="hasBulk" class="cl-pc-ck" binary :model-value="selected.has(r.id)" :input-id="'pk-' + r.id" :aria-label="t('collections.cl_select_one', { title: titleOf(cfg, r) })"
                    @update:model-value="tick(r.id, $event)"
                  />
                  <div class="cl-pc-main">
                    <img v-if="thumbOf(r)" class="thumb" :src="thumbUrl(thumbOf(r).src)" alt="" :style="{ objectFit: L.fit, background: '#fff' }">
                    <Avatar v-else-if="cfg.thumbField" shape="square" class="thumb cl-nophoto"><Icon name="image" size="s16" /></Avatar>
                    <div class="cl-pc-t">
                      <router-link class="t-title cl-link" :to="openPath(r)">{{ titleOf(cfg, r) }}</router-link>
                      <div v-if="subLine(r)" class="url cl-sub">{{ subLine(r) }}</div>
                    </div>
                  </div>
                  <div v-for="f in columns" :key="f.k" class="cl-pc-f"><span class="cl-pc-l">{{ f.label }}:</span> <CellValue :field="f" :value="r[f.k]" /></div>
                  <div v-if="cfg.toggleField" class="cl-pc-f">
                    <span class="cl-pc-l">{{ toggleName }}:</span>
                    <ToggleSwitch :model-value="!!toggleVal[r.id]" :input-id="'ptg-' + r.id" :disabled="!r.translated || !canEdit" :aria-label="`${toggleName}: ${titleOf(cfg, r)}`" @update:model-value="(v) => toggle(r, v)" />
                    <span v-if="!r.translated" class="muted cl-pc-n">{{ t('collections.cl_translate_first_title') }}</span>
                  </div>
                  <div class="cl-pc-s"><LangChips v-if="MULTI" :cfg="cfg" :row="r" :compact="app.languages.list.length > 2" /><StatusChip v-else v-bind="statusOf(cfg, r)" /><Tag v-if="awaitingOf(r)" class="cl-wait" severity="warn" :value="t('collections.awaiting')" /></div>
                  <div class="cl-pc-f muted num"><span class="cl-pc-l">{{ t('collections.cl_col_updated') }}:</span> {{ r.translated ? fmtUpdated(r.updatedAt) : '—' }}</div>
                  <Button
                    class="cl-pc-more cl-more" variant="text" severity="secondary" :aria-label="t('collections.cl_actions_of', { title: titleOf(cfg, r) })" aria-haspopup="menu" :aria-expanded="isOpenFor(r)"
                    @click.stop="openMenu(r, $event)"
                  ><template #icon><Icon name="more" /></template></Button>
                </div>
              </template>
            </AdaptiveTable>

            <!-- cards (in the reorder mode: numbered, a handle on every card; the cards stop being links) -->
            <DataView v-else :value="cards" data-key="id" layout="grid" :class="{ 'cl-busy': refreshing }">
              <template #grid="{ items }">
                <div ref="gridEl" class="cardgrid" :role="reorder.on ? 'list' : null" :aria-label="reorder.on ? t('collections.cl_order_label', { title: cfg.title }) : null">
                  <div
                    v-for="(r, i) in items" :key="r.id" :ref="reorder.on ? sorter.setItemRef(r.id) : null" :data-id="r.id" :role="reorder.on ? 'listitem' : null"
                    :class="['cl-slot', { dragging: reorder.on && sorter.dragKey.value === r.id }]"
                  >
                    <Card :class="['cl-card', { 'cl-rcard': reorder.on, 'cl-off': !r.translated, 'cl-picked': selected.has(r.id) }]">
                      <template #header>
                        <Tag v-if="reorder.on" class="cl-pos" rounded :value="String(i + 1)" aria-hidden="true" />
                        <Checkbox
                          v-else-if="hasBulk" class="cl-cksel" binary :model-value="selected.has(r.id)" :input-id="'ck-' + r.id" :aria-label="t('collections.cl_select_one', { title: titleOf(cfg, r) })"
                          @update:model-value="tick(r.id, $event)"
                        />
                        <img v-if="thumbOf(r)" :src="thumbUrl(thumbOf(r).src, PREVIEW)" alt="" draggable="false" :class="{ logo: L.fit === 'contain' }">
                        <span v-else class="cl-cph" :class="{ logo: L.fit === 'contain' }"><Icon name="image" size="s20" /></span>
                        <Button
                          v-if="!reorder.on" class="cl-cmore" variant="text" severity="secondary" size="small" :aria-label="t('collections.cl_actions_of', { title: titleOf(cfg, r) })" aria-haspopup="menu" :aria-expanded="isOpenFor(r)"
                          @click.stop="openMenu(r, $event)"
                        ><template #icon><Icon name="more" /></template></Button>
                      </template>
                      <template #content>
                        <span class="cl-bd">
                          <router-link v-if="!reorder.on" class="cl-cname" :to="openPath(r)"><b>{{ titleOf(cfg, r) }}</b></router-link>
                          <b v-else>{{ titleOf(cfg, r) }}</b>
                          <p v-if="subLine(r)" class="cl-clip">{{ subLine(r) }}</p>
                          <span class="cl-so">
                            <LangChips v-if="MULTI" :cfg="cfg" :row="r" compact :interactive="!reorder.on" />
                            <StatusChip v-else v-bind="statusOf(cfg, r)" />
                            <Tag v-if="awaitingOf(r)" severity="warn" :value="t('collections.awaiting')" />
                            <template v-if="Array.isArray(r.soc)">
                              <Tag v-for="s in r.soc" :key="s._id" class="cl-soc" severity="secondary"><Icon name="link" size="s14" />{{ s.net }}</Tag>
                            </template>
                          </span>
                        </span>
                      </template>
                      <template v-if="reorder.on" #footer>
                        <span class="cl-rmv">
                          <span class="cl-grip" aria-hidden="true"><Icon name="grip" size="s20" />{{ t('collections.cl_drag') }}</span>
                          <Button class="cl-handle" variant="text" severity="secondary" size="small" :disabled="reorder.saving" v-bind="sorter.handleProps(r)"><template #icon><Icon name="grip" size="s20" /></template></Button>
                        </span>
                      </template>
                    </Card>
                  </div>
                </div>
              </template>
            </DataView>
          </template>

          <ListPager v-if="!reorder.on && rows.length && !wide" v-model:page="page" v-model:per-page="perPage" :total="total" />
        </template>
      </template>
    </Card>

    <ActionMenu ref="rowMenu" :model="menuItems" :label="menu.row ? t('collections.cl_actions_of', { title: titleOf(cfg, menu.row) }) : ''" @show="menu.open = true" @hide="menu.open = false" />

    <ActionDialog :actions="actions" />
  </div>
</template>

<style scoped>
.cl-sheet :deep(.p-card-body) { padding: 0; }
.cl-sheet { overflow: hidden; }
.cl-wait { margin-left: 6px; }
.cl-add { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; }
.cl-addnote { font-size: var(--t-xs); color: var(--ink-3); max-width: 300px; text-align: right; line-height: 1.35; }
.cl-addnote.c { text-align: center; max-width: 44ch; }
/* a record without a version in this language: named by its main-language title, quieter than the translated ones */
.cl-off .cl-link, .cl-off .cl-cname { color: var(--ink-2); }
.cl-off .thumb, .cl-card.cl-off img, .cl-card.cl-off .cl-cph { opacity: .6; }
.cl-key { display: flex; gap: 16px; flex-wrap: wrap; padding: 8px 14px; font-size: var(--t-xs); color: var(--ink-2); border-bottom: 1px solid var(--hair-2); background: var(--sheet-2); }
.cl-k { display: inline-flex; align-items: center; gap: 6px; }
.cl-k i { width: 8px; height: 8px; border-radius: 50%; background: var(--green); }
.cl-k.chg i { background: var(--mag); }
.cl-k.off i { background: transparent; box-shadow: inset 0 0 0 1.5px var(--ctl); }
.cl-pad { padding: 18px 22px; }
.cl-warn { margin: 12px 14px; }
.cl-tree { padding: 14px; }
.cl-treenote { margin: 0 0 12px; max-width: 78ch; font-size: var(--t-sm); line-height: 1.45; color: var(--ink-2); }
.cl-tn { display: flex; align-items: center; gap: 12px; min-width: 0; }
.cl-tn .cl-link { font-weight: 600; }
.cl-tsub { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--t-sm); }
.cl-tk { font-size: var(--t-xs); font-variant-numeric: tabular-nums; }
.cl-ts { margin-left: auto; flex: none; }
.kb-t { font-weight: 600; white-space: normal; }
.kb-s { margin-top: 6px; }
.cl-t :deep(.c-th) { width: 70px; }
.cl-t :deep(.c-ac) { width: 56px; text-align: right; }
.cl-t :deep(.c-tg) { width: 120px; }
.cl-t :deep(th.c-tg) { white-space: nowrap; }
.cl-t :deep(.c-up) { white-space: nowrap; width: 170px; }
.cl-t :deep(.c-name) { max-width: 0; width: 46%; }
.cl-t :deep(.c-lg) { white-space: nowrap; }
.cl-t :deep(.c-lg .lcs) { flex-wrap: nowrap; }
.cl-link { color: var(--ink); text-decoration: none; display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; }
.cl-link:hover { color: var(--brand-text); text-decoration: underline; }
.cl-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cl-t .thumb { width: 48px; height: 48px; display: block; border-radius: 5px; }
.cl-nophoto { display: grid; place-items: center; color: var(--ink-3); background: var(--hair-2); }
.cl-more { color: var(--ink-2); }
.cl-more[aria-expanded="true"] { color: var(--brand-text); }

/* cards: the whole card opens the record (stretched link), the menu button sits above it */
.cl-card { position: relative; flex: 1; min-width: 0; overflow: hidden; }
.cl-card:focus-within { box-shadow: var(--sh-2); border-color: var(--ctl); }
.cl-card:hover { box-shadow: var(--sh-2); border-color: var(--ctl); }
.cl-card :deep(.p-card-body) { padding: 0; }
.cl-card :deep(.p-card-header img) { width: 100%; aspect-ratio: 4/3; object-fit: cover; object-position: top; display: block; background: var(--hair-2); }
.cl-cname { color: var(--ink); text-decoration: none; }
.cl-cname::after { content: ""; position: absolute; inset: 0; }
.cl-cname:hover b { color: var(--brand-text); }
.cl-card :deep(.p-card-header img.logo) { object-fit: contain; background: #fff; padding: 18px; aspect-ratio: 16/9; }
.cl-cph { aspect-ratio: 4/3; display: grid; place-items: center; background: var(--hair-2); color: var(--ink-3); }
.cl-cph.logo { aspect-ratio: 16/9; }
.cl-bd { padding: 11px 12px 12px; display: flex; flex-direction: column; gap: 6px; }
.cl-bd b { font-weight: 620; line-height: 1.25; }
.cl-bd p { font-size: var(--t-sm); color: var(--ink-2); line-height: 1.4; margin: 0; }
.cl-so { display: flex; gap: 6px; flex-wrap: wrap; margin-top: auto; padding-top: 4px; align-items: center; }
.cl-clip { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.cl-cmore.p-button { position: absolute; top: 8px; right: 8px; z-index: 1; background: rgba(255,255,255,.92); }

/* the grid item is the slot: it keeps the card in the grid cell */
.cl-slot { position: relative; display: flex; }

/* reorder mode: the handle moves the card (mouse, finger, keyboard on it) */
.cl-rbar { position: sticky; top: 12px; z-index: 5; margin-bottom: 16px; padding: 10px 12px 10px 16px; background: var(--cy-50); border: 1px solid var(--cy-200); border-radius: var(--r-lg); color: var(--cy-dd); box-shadow: var(--sh-2); gap: 10px; flex-wrap: nowrap; }
.cl-rbar :deep(.p-toolbar-start) { flex: 1; gap: 10px; min-width: 0; }
.cl-rbar :deep(.p-toolbar-end) { gap: 8px; }
.cl-rbar p { font-weight: 550; line-height: 1.35; margin: 0; }
.cl-rcard { user-select: none; -webkit-user-select: none; }
.cl-rcard:hover { border-color: var(--cy); }
.cl-slot.dragging .cl-card { opacity: .4; }
.cl-pos.p-tag { position: absolute; top: 8px; left: 8px; z-index: 1; min-width: 28px; height: 28px; background: var(--cy); color: var(--brand-ink); font-size: var(--t-sm); font-weight: 650; font-variant-numeric: tabular-nums; box-shadow: 0 0 0 2px #fff; justify-content: center; }
.cl-rmv { display: flex; align-items: center; gap: 2px; padding: 6px 8px 6px 12px; border-top: 1px solid var(--hair-2); background: var(--sheet-2); }
.cl-grip { display: inline-flex; align-items: center; gap: 4px; margin-right: auto; color: var(--ink-3); font-size: var(--t-xs); font-weight: 560; }
.cl-handle.p-button { cursor: grab; touch-action: none; }

/* search + filters */
.cl-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; padding: 12px 14px; border-bottom: 1px solid var(--hair); }
.cl-qsearch { width: 240px; flex: none; }
.cl-qi { display: flex; flex-direction: column; gap: 3px; }
.lf-l { font-size: var(--t-xs); font-weight: 580; color: var(--ink-2); line-height: 1.2; }
.cl-sortbox.p-select { width: auto; min-width: 170px; }
.cl-reset { align-self: flex-end; }
.cl-bar .grow { align-self: center; margin-left: auto; color: var(--ink-2); font-size: var(--t-sm); }
.cl-viewbox { align-self: flex-end; }
.cl-busy { opacity: .6; transition: opacity var(--dur); pointer-events: none; }
.cl-t :deep(.c-x) { white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
.cl-t :deep(.c-num) { text-align: right; }
.cl-t :deep(.c-ck) { width: 44px; padding-right: 0; }
.cl-picked, .cl-t :deep(tr.cl-picked) { background: var(--cy-50); }
.cl-t :deep(tr.click) { cursor: pointer; }
.cl-tgw { display: inline-flex; }
.cl-cksel.p-checkbox { position: absolute; top: 8px; left: 8px; z-index: 2; background: rgba(255,255,255,.92); border-radius: 6px; }

/* the table of cards on a phone */
.cl-pc { position: relative; display: flex; flex-direction: column; gap: 4px; padding: 2px 44px 2px 0; cursor: pointer; }
.cl-pc:has(.cl-pc-ck) { padding-left: 40px; }
.cl-pc-ck { position: absolute; top: 0; left: 0; }
.cl-pc-main { display: flex; gap: 10px; align-items: center; }
.cl-pc-t { min-width: 0; }
.cl-pc-f { font-size: var(--t-sm); color: var(--ink-2); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.cl-pc-l { color: var(--ink-3); }
.cl-pc-s { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
.cl-pc-more { position: absolute; top: -4px; right: -6px; }
.cl-sel { position: sticky; top: 12px; z-index: 5; margin-bottom: 12px; padding: 8px 12px; background: var(--cy-50); border: 1px solid var(--cy-200); border-radius: var(--r-lg); color: var(--cy-dd); box-shadow: var(--sh-2); gap: 8px; flex-wrap: wrap; }
.cl-sel :deep(.p-toolbar-end) { flex-wrap: wrap; gap: 8px; margin-left: auto; }
.cl-sel b { margin-right: 6px; }
.cl-sel-x { margin-left: auto; }

/* phone */
@media (max-width: 767px) {
  .page-h .actions { width: 100%; gap: 8px; }
  .page-h .actions .p-button { flex: 1 1 auto; }
  .cl-add { flex: 1 1 100%; align-items: stretch; order: -1; }
  .cl-addnote { max-width: none; text-align: left; }
  .cl-link { white-space: normal; }
  .cl-t .thumb { width: 56px; height: 56px; }
  .cl-bar { align-items: stretch; padding: 12px; }
  .cl-bar .cl-qsearch { flex: 1 1 100%; width: auto; }
  .cl-bar .cl-viewbox { align-self: stretch; flex: 1 1 100%; width: auto; display: flex; }
  .cl-bar .cl-viewbox :deep(.p-togglebutton) { flex: 1; }
  .cl-bar .cl-reset { display: none; } /* the sheet has «Сбросить» */
  .cl-bar .grow { flex: 1 1 100%; margin-left: 0; }
  .cl-sortbox.p-select { min-width: 0; width: 100%; }
  .cl-key { padding: 8px 12px; }
  .cardgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 12px; }
  .cl-bd { padding: 9px 10px 10px; }
  .cl-cksel.p-checkbox { top: 2px; left: 2px; }
  .cl-cmore.p-button { top: 4px; right: 4px; }
  /* the ticked rows: a bar at the bottom edge, in reach of the thumb */
  .cl-sel { position: fixed; z-index: 120; left: 12px; right: 12px; top: auto; bottom: calc(14px + env(safe-area-inset-bottom)); margin: 0; padding: 10px 12px; box-shadow: var(--sh-3); }
  .cl-sel :deep(.p-toolbar-start) { flex: 1 1 100%; }
  .cl-sel :deep(.p-toolbar-end) { margin-left: 0; width: 100%; }
  .cl-sel :deep(.p-button) { flex: 1 1 auto; }
  .cl-sel-x { margin-left: 0; }
  .cl-rbar { top: calc(60px + env(safe-area-inset-top)); flex-wrap: wrap; padding: 10px 12px; }
  .cl-rbar :deep(.p-toolbar-start) { flex: 1 1 100%; }
  .cl-rbar :deep(.p-toolbar-end) { width: 100%; }
  .cl-rbar :deep(.p-button) { flex: 1 1 auto; }
  .cl-rmv { padding: 4px 6px 4px 10px; }
  .cl-tree { padding: 10px; }
  .cl-tn { flex-wrap: wrap; gap: 2px 8px; }
  .cl-ts { margin-left: 0; }
}
</style>
