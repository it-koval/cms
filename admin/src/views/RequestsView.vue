<script setup>
// Заявки: list with filters (phone, status, form, period) and a drawer per request (route /requests/:id).
// The work status (New / In progress / Closed / Spam), the private note and the delivery to the messengers
// state are all fields of the request (api.requests); «new» is the work status «Новая», for the badge, the bold rows and the filter alike.
// VIEWS: «Таблица» and «Доска» (columns Новая / В работе / Закрыта; a card dragged to another column, or moved with its arrows, changes the work status of the request — the same update as in the drawer).
// The choice is kept for the person on the server (api.prefs, «requests.view»). Spam is not on the board (it is not work), the board says how many are hidden.
// On a site with 2+ languages the list has a «Язык» column (the language version of the site the request came from) and a «Язык» filter; a one-language site has neither.
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api/index.js'
import { app, can, refreshCounters } from '@/stores/app.js'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DatePicker from 'primevue/datepicker'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Icon from '@/components/ui/Icon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import AnySelect from '@/components/collections/list/AnySelect.vue'
import { fromDate, toDate } from '@/components/form/fields/dateAdapter.js'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import RequestDrawer from '@/components/requests/RequestDrawer.vue'
import Tag from 'primevue/tag'
import { tip } from '@/primevue/tip.js'
import { workTag } from '@/components/requests/workTag.js'
import KanbanBoard from '@/components/ui/KanbanBoard.vue'
import FilterSheet from '@/components/ui/FilterSheet.vue'
import ListPager from '@/components/collections/list/ListPager.vue'
import { useListCursor } from '@/composables/useListCursor.js'
import { useToast } from '@/components/ui/useToast.js'
import { WORK_STATUSES, deliveryFailed, isNewRequest, workLabel, workOf } from '@/composables/requestMeta.js'
import { fmtDT } from '@/utils/format.js'
import { t } from '@/i18n/index.js'
import { isMulti, langName, tag as langTag } from '@/utils/locales.js'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const MULTI = isMulti()
const f = reactive({ q: '', status: '', form: '', locale: '', period: '', from: '', to: '' })
// deep link from «Сегодня»: /requests?status=failed
if (typeof route.query.status === 'string' && [...WORK_STATUSES.map((s) => s[0]), 'failed'].includes(route.query.status)) f.status = route.query.status
const rows = ref([])
const total = ref(0)
const page = ref(1)
const perPage = ref(50)
const forms = ref([])
const loading = ref(true)
const replacing = ref(true)
const { cursors, position, accept, parameters } = useListCursor()
const loadError = ref('')
const maxDate = new Date()

const visible = rows
const filtersOn = computed(() => !!(f.q || f.status || f.form || f.locale || f.period))
// how many of the filters behind «Фильтры» (phone) are on; the search stays in view
const activeCount = computed(() => [f.status, f.form, f.locale, f.period].filter(Boolean).length)
const badRange = computed(() => f.period === 'custom' && f.from && f.to && f.from > f.to)
const openId = computed(() => (route.params.id ? Number(route.params.id) : null))

let seq = 0
async function load(replace = false) {
  const my = ++seq
  loading.value = true
  if (replace) replacing.value = true
  loadError.value = ''
  try {
    const paging = parameters()
    const list = await api.requests.list({ ...f, page: page.value, perPage: perPage.value, ...paging })
    if (my !== seq) return // a newer request is on its way
    const last = Math.max(1, Math.ceil(list.total / list.perPage))
    if (!list.items.length && (list.page > last || paging.cursor)) return go(Math.min(list.page, last), true)
    accept(list)
    rows.value = list.items
    total.value = list.total
    replacing.value = false
  } catch (e) {
    if (my === seq) loadError.value = e.message || t('ui.rq_load_failed')
  } finally {
    if (my === seq) loading.value = false
  }
}

function go(next, reset = false) {
  clearTimeout(timer)
  position(next, reset)
  page.value = next
  return load(true)
}
function setPerPage(size) {
  perPage.value = size
  go(1, true)
}

// the view (table / board) is kept for the person; until it is read the table shows
const view = ref('table')
const VIEW_KEY = 'requests.view'
onMounted(async () => {
  forms.value = await api.requests.forms().catch(() => [])
  const saved = await api.prefs.get(VIEW_KEY)
  if (saved === 'board' || saved === 'table') view.value = saved
  await load()
})
function setView(v) {
  view.value = v
  api.prefs.put(VIEW_KEY, v).catch(() => { /* not kept: the screen works all the same */ })
}

// the board: the three working columns; a request moves between them (work status), the order inside a column is by time
const BOARD = WORK_STATUSES.filter((s) => s[0] !== 'spam').map(([value, label]) => ({ value, label }))
const board = computed(() => visible.value.filter((r) => workOf(r) !== 'spam'))
const spamHidden = computed(() => visible.value.length - board.value.length)
const boardBusy = ref(false)
const canEdit = computed(() => can('requests', 'edit'))
async function moveCard({ item, to }) {
  if (!canEdit.value || boardBusy.value) return
  const before = rows.value
  rows.value = rows.value.map((r) => (r.id === item.id ? { ...r, work: to } : r))
  boardBusy.value = true
  try {
    await api.requests.update(item.id, { work: to })
    await onChanged()
    toast.show(t('ui.rq_moved', { id: item.id, status: workLabel(to) }), { undoLabel: t('ui.toast_return'), undo: async () => { try { await api.requests.update(item.id, { work: workOf(item) }); await onChanged() } catch (e) { toast.error(e.message) } } })
  } catch (e) {
    rows.value = before
    toast.error(e.message || t('ui.rq_move_failed'))
  } finally {
    boardBusy.value = false
  }
}

let timer = null
watch(() => f.q, () => {
  ++seq
  position(1, true)
  page.value = 1
  replacing.value = loading.value = true
  clearTimeout(timer)
  timer = setTimeout(() => go(1, true), 220)
})
watch(() => [f.status, f.form, f.locale, f.period, f.from, f.to], () => go(1, true))
onBeforeUnmount(() => { ++seq; clearTimeout(timer) })

// the filters are AnySelects with '' = «any»: one handler per field, and a pick of the value that is already set does nothing there
const STATUSES = computed(() => [{ value: '', label: t('ui.rq_any_status') }, ...WORK_STATUSES.map((s) => ({ value: s[0], label: s[1] })), { value: 'failed', label: t('ui.rq_failed') }])
const FORMS = computed(() => [{ value: '', label: t('ui.rq_any_form') }, ...forms.value.map((p) => ({ value: p.key, label: p.title }))])
const LANGS = computed(() => [{ value: '', label: t('ui.rq_any_language') }, ...app.languages.list.map((l) => ({ value: l.code, label: l.name }))])
const PERIODS = computed(() => [
  { value: '', label: t('ui.rq_period_all') }, { value: 'today', label: t('ui.rq_period_today') }, { value: '7', label: t('ui.rq_period_7') },
  { value: '30', label: t('ui.rq_period_30') }, { value: 'custom', label: t('ui.rq_period_custom') },
])
const VIEWS = computed(() => [{ value: 'table', label: t('ui.rq_table') }, { value: 'board', label: t('ui.rq_board') }])
// the custom period: the filter keeps 'YYYY-MM-DD', DatePicker works with Dates (dateAdapter.js: local noon)
const setDay = (key, date) => { const next = fromDate(date); if (next !== f[key]) f[key] = next }
// SelectButton clears the choice when the chosen button is pressed again: the view stays
const pickView = (v) => { if (v && v !== view.value) setView(v) }
// a row opens with Enter and Space as well as the click (the keydown of a row bubbles to the table; only the row itself counts, not a link inside it)
function onRowKey(e) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  const tr = e.target
  if (!(tr instanceof HTMLElement) || !tr.matches('tr[data-p-index]')) return
  const r = visible.value[Number(tr.dataset.pIndex)]
  if (!r) return
  e.preventDefault()
  open(r)
}
const TABLE_PT = { bodyRow: ({ context }) => ({ tabindex: 0, 'aria-label': visible.value[context.index] ? rowLabel(visible.value[context.index]) : undefined }) }

function reset() { Object.assign(f, { q: '', status: '', form: '', locale: '', period: '', from: '', to: '' }) }

const open = (r) => router.push({ name: 'requests', params: { id: r.id } })
const closeDrawer = () => router.push({ name: 'requests' })
async function onChanged() {
  await Promise.all([load(), refreshCounters()])
}
const countText = computed(() => t('ui.rq_count', { count: visible.value.length, total: total.value }))
// the name of a row for screen readers: «Заявка № 12, +7…, новая, English»
const rowLabel = (r) => t('ui.rq_card_label', { id: r.id, phone: r.phone }) + (isNewRequest(r) ? ', ' + t('ui.rq_row_new') : '') + (MULTI ? ', ' + langName(r.locale) : '')
</script>

<template>
  <div class="page">
    <div class="page-h">
      <div>
        <h1>{{ t('ui.rq_title') }}</h1>
        <p class="sub">{{ t('ui.rq_sub') }}</p>
      </div>
    </div>

    <Card class="rq-sheet" :aria-busy="loading">
      <template #content>
        <div :class="['rq-bar', { 'rq-multi': MULTI }]">
          <IconField class="rq-search">
            <label class="sr" for="rq-q">{{ t('ui.rq_search_label') }}</label>
            <InputIcon><Icon name="search" size="s16" /></InputIcon>
            <InputText id="rq-q" v-model="f.q" type="search" :placeholder="t('ui.rq_phone')" inputmode="tel" autocomplete="off" />
          </IconField>
          <FilterSheet :count="activeCount" @reset="reset">
            <AnySelect :model-value="f.status" :options="STATUSES" :aria-label="t('ui.rq_status')" @update:model-value="f.status = $event" />
            <AnySelect :model-value="f.form" :options="FORMS" :aria-label="t('ui.rq_form')" @update:model-value="f.form = $event" />
            <AnySelect v-if="MULTI" :model-value="f.locale" :options="LANGS" :aria-label="t('ui.rq_locale_label')" @update:model-value="f.locale = $event" />
            <AnySelect :model-value="f.period" :options="PERIODS" :aria-label="t('ui.rq_period')" @update:model-value="f.period = $event" />
            <span v-if="f.period === 'custom'" class="rq-dates">
              <label for="rq-from">{{ t('ui.rq_from') }}</label>
              <DatePicker input-id="rq-from" :model-value="toDate(f.from)" date-format="yy-mm-dd" manual-input show-button-bar append-to="body" :max-date="maxDate" @update:model-value="setDay('from', $event)" />
              <label for="rq-to">{{ t('ui.rq_to') }}</label>
              <DatePicker input-id="rq-to" :model-value="toDate(f.to)" date-format="yy-mm-dd" manual-input show-button-bar append-to="body" :max-date="maxDate" @update:model-value="setDay('to', $event)" />
            </span>
          </FilterSheet>
          <span class="grow num" aria-live="polite">{{ replacing ? '' : countText }}</span>
          <SelectButton class="rq-views" :model-value="view" :options="VIEWS" option-label="label" option-value="value" :allow-empty="false" :aria-label="t('ui.rq_view')" @update:model-value="pickView" />
        </div>
        <Message v-if="badRange" class="rq-warn" severity="warn" :closable="false">{{ t('ui.rq_bad_range') }}</Message>

        <div v-if="loadError" class="rq-pad"><Message severity="error" :closable="false">{{ loadError }} <Button size="small" variant="outlined" severity="secondary" :label="t('ui.retry')" @click="load()" /></Message></div>
        <div v-if="replacing && loading" class="rq-pad"><div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(6)" :key="r.key" :width="r.width" :height="r.height" /></div></div>
        <template v-else-if="!replacing && visible.length && view === 'board'">
          <KanbanBoard :columns="BOARD" :items="board" :column-of="workOf" :label="(r) => t('ui.rq_card_label', { id: r.id, phone: r.phone })" :disabled="boardBusy || !canEdit" :aria-label="t('ui.rq_board_label')" :empty-text="t('ui.rq_board_empty')" @move="moveCard">
            <template #card="{ item }">
              <Button :class="['rq-card', { unread: isNewRequest(item) }]" variant="text" severity="secondary" @click="open(item)">
                <span class="rq-c1"><b class="num">{{ t('ui.rq_number', { id: item.id }) }}</b><span class="muted num">{{ fmtDT(item.dt) }}</span></span>
                <span class="rq-c2 ph">{{ item.phone }}</span>
                <span v-if="item.city || item.place" class="rq-c3 muted">{{ [item.city, item.place].filter(Boolean).join(' · ') }}</span>
                <span v-if="deliveryFailed(item) || MULTI" class="rq-c4"><Tag v-if="deliveryFailed(item)" severity="danger"><Icon name="warn" size="s14" />{{ t('ui.rq_not_delivered') }}</Tag><Tag v-if="MULTI" class="lg" severity="secondary" v-tooltip="tip(langName(item.locale))"><span aria-hidden="true">{{ langTag(item.locale) }}</span><span class="sr"> ({{ langName(item.locale) }})</span></Tag></span>
              </Button>
            </template>
          </KanbanBoard>
          <p v-if="spamHidden" class="rq-spam muted">{{ t('ui.rq_spam_hidden', { count: spamHidden }) }}</p>
        </template>
        <AdaptiveTable
          v-else-if="!replacing && visible.length" class="rq-t" :value="visible" data-key="id" :row-class="(r) => (isNewRequest(r) ? 'rq-row unread' : 'rq-row')" :pt="TABLE_PT" :aria-label="t('ui.rq_title')"
          @row-click="({ data }) => open(data)" @keydown="onRowKey"
        >
          <Column :header="t('ui.rq_col_number')" body-class="num"><template #body="{ data: r }"><span class="rq-id">{{ r.id }}</span></template></Column>
          <Column :header="t('ui.rq_col_received')" body-class="nw num"><template #body="{ data: r }">{{ fmtDT(r.dt) }}</template></Column>
          <Column :header="t('ui.rq_phone')" body-class="nw"><template #body="{ data: r }"><span class="ph">{{ r.phone }}</span></template></Column>
          <Column :header="t('ui.rd_city')"><template #body="{ data: r }">{{ r.city }}</template></Column>
          <Column :header="t('ui.rq_form')" header-class="rq-form" body-class="rq-form"><template #body="{ data: r }">{{ r.place }}</template></Column>
          <Column v-if="MULTI" :header="t('ui.language')" body-class="nw rq-lg"><template #body="{ data: r }"><Tag class="lg" severity="secondary" v-tooltip="tip(langName(r.locale))"><span aria-hidden="true">{{ langTag(r.locale) }}</span><span class="sr"> ({{ langName(r.locale) }})</span></Tag></template></Column>
          <Column :header="t('ui.rq_status')" body-class="nw">
            <template #body="{ data: r }">
              <span class="rq-st">
                <Tag :value="workLabel(workOf(r))" v-bind="workTag(workOf(r))" />
                <Tag v-if="deliveryFailed(r)" severity="danger"><Icon name="warn" size="s14" />{{ t('ui.rq_not_delivered') }}</Tag>
              </span>
            </template>
          </Column>
          <template #card="{ data: r }">
            <Button :class="['rq-pc', { unread: isNewRequest(r) }]" variant="text" severity="secondary" :aria-label="rowLabel(r)" @click="open(r)">
              <span class="rq-c1"><b class="num">{{ t('ui.rq_number', { id: r.id }) }}</b><span class="muted num">{{ fmtDT(r.dt) }}</span></span>
              <span class="rq-c2 ph">{{ r.phone }}</span>
              <span v-if="r.city" class="rq-c3 muted">{{ r.city }}</span>
              <span v-if="r.place" class="rq-c3 rq-card-form">{{ r.place }}</span>
              <span class="rq-c4">
                <Tag :value="workLabel(workOf(r))" v-bind="workTag(workOf(r))" />
                <Tag v-if="deliveryFailed(r)" severity="danger"><Icon name="warn" size="s14" />{{ t('ui.rq_not_delivered') }}</Tag>
                <Tag v-if="MULTI" class="lg" severity="secondary"><span aria-hidden="true">{{ langTag(r.locale) }}</span><span class="sr"> ({{ langName(r.locale) }})</span></Tag>
              </span>
            </Button>
          </template>
        </AdaptiveTable>
        <EmptyState v-else-if="!loadError && filtersOn" icon="search" :title="t('ui.rq_empty_filtered_title')" :text="t('ui.rq_empty_filtered_text')">
          <Button :label="t('ui.rq_reset_filters')" @click="reset" />
        </EmptyState>
        <EmptyState v-else-if="!loadError" icon="inbox" :title="t('ui.rq_empty_title')" :text="t('ui.rq_empty_text')" />
        <ListPager v-if="total" :page="page" :per-page="perPage" :sizes="[25, 50, 100]" :total="total" :cursors="cursors" :busy="replacing && loading" @update:page="go" @update:per-page="setPerPage" />
      </template>
    </Card>

    <RequestDrawer :request-id="openId" @close="closeDrawer" @changed="onChanged" />
  </div>
</template>

<style scoped>
.rq-sheet :deep(.p-card-body){padding:0}
.rq-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-bottom:1px solid var(--hair)}
.rq-bar .rq-search{flex:1 1 220px;max-width:340px}
.rq-bar :deep(.p-select){width:auto;min-width:150px}
.rq-bar .grow{margin-left:auto;color:var(--ink-2);font-size:var(--t-sm)}
.rq-dates{display:flex;align-items:center;gap:8px}
.rq-dates :deep(.p-datepicker){flex:1;min-width:0}
@media (max-width:767px){
  .rq-bar{padding:12px}
  .rq-bar .rq-search{flex:1 1 100%;max-width:none}
  .rq-bar :deep(.p-select){width:100%;min-width:0}
  .rq-bar :deep(.fs-btn){flex:1 1 auto}
}
/* the table of cards on a phone: one card is one button */
.rq-pc.p-button{display:flex;flex-direction:column;align-items:flex-start;gap:3px;width:100%;height:auto;padding:0;text-align:left;font:inherit;color:var(--ink);justify-content:flex-start}
.rq-pc.unread .rq-c2{font-weight:650}
.rq-card-form{overflow-wrap:anywhere;font-size:var(--t-sm)}
.rq-pad{padding:14px}
.rq-lg :deep(.lg){margin-left:0}
:deep(.rq-form){overflow-wrap:anywhere}
@media (min-width:768px){:deep(th.rq-form),:deep(td.rq-form){width:22%;min-width:9rem}}
/* one more filter on a multilingual site: the search gives some room so the toolbar stays on one line */
.rq-multi .rq-search{flex-basis:160px}
.rq-multi :deep(.p-select){min-width:130px}
.rq-st{display:inline-flex;gap:6px;align-items:center}
.rq-warn{margin:0;border-radius:0}
.rq-views{flex:none}
.rq-card.p-button{display:flex;flex-direction:column;align-items:flex-start;gap:3px;width:100%;height:auto;padding:0;text-align:left;font:inherit;color:var(--ink);justify-content:flex-start}
.rq-card.unread .rq-c2{font-weight:650}
.rq-c1{display:flex;gap:10px;justify-content:space-between;width:100%;font-size:var(--t-sm);font-weight:400}
.rq-c2{font-weight:600;font-variant-numeric:tabular-nums}
.rq-c3{font-size:var(--t-sm);font-weight:400}
.rq-c4{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:3px}
.rq-spam{padding:0 14px 12px;font-size:var(--t-sm)}
/* the board of a phone: the tab of a column («Closed») keeps its whole name, the row of tabs scrolls (Tabs scrollable) instead of cutting a label */
.rq-sheet :deep(.p-tab){flex:none;white-space:nowrap;max-width:none;overflow:visible}
:deep(tr.rq-row:focus-visible){outline-offset:-2px;background:var(--cy-50)}
:deep(tr.unread td){font-weight:600}
:deep(tr.rq-row){cursor:pointer}
</style>
