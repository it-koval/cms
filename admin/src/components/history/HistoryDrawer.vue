<script setup>
// «История» of a page, a record, a group of settings or a menu: a drawer with who changed what and when, one entry opened (what it changed, and what
// returning to it would change now), and «Вернуть эту версию». The return makes the DRAFT that version and is itself written to the history; nothing goes live by itself.
//   <HistoryDrawer v-model:open="o" kind="page" :resource-id="id" :locale="loc" :can-restore="canEdit" @restored="reload" />
// A Drawer of PrimeVue in the layer stack (SPEC 2.3): one Escape closes it, never while a version is being restored (the cross, the mask and Escape all wait).
// RIGHTS: the server decides; a person without «Править» only reads (canRestore=false hides the button). The page or record must be saved before opening (the parent flushes its autosave).
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import EmptyState from '@/components/ui/EmptyState.vue'
import ChangeRows from './ChangeRows.vue'
import { api } from '@/api/index.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { useToast } from '@/components/ui/useToast.js'
import { fmtDT } from '@/utils/format.js'
import { isMulti, langName } from '@/utils/locales.js'
import { t } from '@/i18n/index.js'
import { actionLabel, kindOf, shortSummary, whoLabel } from './historyWords.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  kind: { type: String, required: true }, // page | item | settings | menu
  resourceId: { type: String, required: true },
  locale: { type: String, default: '' },
  canRestore: { type: Boolean, default: true },
})
const emit = defineEmits(['update:open', 'restored'])
const confirm = useConfirm()
const toast = useToast()

const subject = computed(() => kindOf(props.kind))
const multi = computed(() => isMulti() && !!props.locale)
const scope = ref(undefined)
const items = ref([])
const total = ref(0)
const keep = ref(0)
const loading = ref(false)
const more = ref(false)
const error = ref('')
const opened = ref(null) // the entry on screen: { …entry, against, current }
const openBusy = ref(0) // id of the entry being opened
const restoring = ref(false)
const close = () => { if (!restoring.value) emit('update:open', false) }
const layer = useLayer({ close, scrollLock: true })
const SCOPES = computed(() => [{ value: 'this', label: t('ui.history_this_language') }, { value: 'all', label: t('ui.history_all_languages') }])
let seq = 0
let context = 0
let resource = 0

async function load({ append = false } = {}) {
  if (append && more.value) return
  const my = ++seq
  if (append) more.value = true
  else { loading.value = true; error.value = '' }
  try {
    const r = await api.history.list(props.kind, props.resourceId, { locale: props.locale, scope: scope.value, limit: 30, offset: append ? items.value.length : 0 })
    if (my !== seq) return
    items.value = append ? [...items.value, ...r.items] : r.items
    total.value = r.total
    keep.value = r.keep
  } catch (e) {
    if (my !== seq) return
    error.value = e.message || t('ui.history_load_failed')
  } finally {
    if (my === seq) { loading.value = false; more.value = false }
  }
}

function invalidate() {
  ++seq
  ++context
  opened.value = null
  openBusy.value = 0
  more.value = false
}

function changeScope(value) {
  const next = value === 'all' ? 'all' : undefined
  if (!value || scope.value === next) return // SelectButton announces the same pick again, and a click on the chosen button would unselect it
  scope.value = next
  invalidate()
  load()
}

watch([() => props.open, () => props.kind, () => props.resourceId, () => props.locale], ([open, kind, id, locale], previous) => {
  if (kind !== previous[1] || id !== previous[2] || locale !== previous[3]) {
    ++resource
    restoring.value = false
  }
  invalidate()
  scope.value = undefined
  if (open) load()
}, { immediate: true })
onBeforeUnmount(() => { ++resource; invalidate() })

async function show(e) {
  if (openBusy.value) return
  const here = context
  openBusy.value = e.id
  try {
    const entry = await api.history.entry(e.id)
    if (here === context) opened.value = entry
  } catch (err) {
    if (here === context) toast.error(err.message || t('ui.history_open_failed'))
  } finally {
    if (here === context) openBusy.value = 0
  }
}

const lead = computed(() => {
  const o = opened.value
  if (!o) return ''
  const whoAndWhen = `${whoLabel(o)}, ${fmtDT(o.updatedAt)}`
  return multi.value && o.locale ? `${langName(o.locale)} · ${whoAndWhen}` : whoAndWhen
})
const sameAsNow = computed(() => !!opened.value && (opened.value.current || opened.value.same))
const restorable = computed(() => !!opened.value && opened.value.action !== 'delete_locale' && opened.value.canRestore !== false)

async function restore() {
  const o = opened.value
  if (!o || !restorable.value || restoring.value) return
  const here = context
  const target = resource
  restoring.value = true
  try {
    const message = t(`ui.history_restore_msg_${subject.value}`, { when: fmtDT(o.updatedAt) })
    const locale = o.locale || props.locale
    const ok = await confirm({
      title: t('ui.history_restore_title'),
      message: multi.value && locale ? `${t('ui.history_restore_language', { lang: langName(locale) })} ${message}` : message,
      confirmLabel: t('ui.history_restore'), cancelLabel: t('ui.history_not_now'),
    })
    if (!ok || here !== context) return
    const r = await api.history.restore(o.id)
    if (target !== resource) return
    const restoredLocale = r.locale || locale
    if (multi.value && restoredLocale && restoredLocale !== props.locale) {
      toast.show(t('ui.history_restored_elsewhere', { lang: langName(restoredLocale) }))
    } else {
      toast.show(t('ui.history_restored'))
      emit('restored', r)
    }
    if (props.open) {
      opened.value = null
      await load()
    }
  } catch (e) {
    if (target === resource) toast.error(e.message || t('ui.history_restore_failed'))
  } finally {
    if (target === resource) restoring.value = false
  }
}
</script>

<template>
  <Drawer
    :visible="open" v-bind="layer.bind" position="right" :header="opened ? actionLabel(opened) : t('ui.history_title')" class="hd-drawer" :style="{ width: 'min(480px, 100vw)' }" :dismissable="!restoring" :show-close-icon="!restoring"
    :close-on-escape="false" :block-scroll="true" @update:visible="(v) => { if (!v) close() }"
  >
    <SelectButton
      v-if="multi" class="hd-lang" :model-value="scope === 'all' ? 'all' : 'this'" :options="SCOPES" option-label="label" option-value="value" :allow-empty="false" :disabled="restoring"
      :aria-label="t('ui.language')" @update:model-value="changeScope"
    >
      <template #option="{ option }"><span :data-history-scope="option.value === 'all' ? 'all' : undefined">{{ option.label }}</span></template>
    </SelectButton>
    <template v-if="opened">
      <Button class="hd-back" variant="text" size="small" :label="t('ui.history_back_all')" @click="opened = null"><template #icon><Icon name="chevL" size="s14" /></template></Button>
      <p class="hd-lead">{{ lead }}</p>

      <section v-if="opened.action !== 'delete'">
        <h3 class="hd-h">{{ t('ui.history_what_changed') }}</h3>
        <ChangeRows v-if="opened.summary.length" :rows="opened.summary" />
        <p v-else class="muted hd-p">{{ t(opened.baseline ? 'ui.history_baseline' : 'ui.history_no_details') }}</p>
      </section>
      <p v-else class="hd-p">{{ t(kind === 'page' ? 'ui.history_deleted_page' : 'ui.history_deleted_item') }} {{ t(opened.inTrash ? 'ui.history_in_trash' : 'ui.history_restored_already') }}</p>

      <!-- only when restoring would change something; the current version needs no «what changes» block -->
      <section v-if="opened.action !== 'delete' && restorable && !sameAsNow">
        <h3 class="hd-h">{{ t('ui.history_what_changes') }}</h3>
        <p class="muted hd-p">{{ t('ui.history_against', { count: opened.against.length }) }}</p>
        <ChangeRows :rows="opened.against" />
      </section>
    </template>

    <template v-else>
      <div v-if="loading" aria-busy="true"><div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(6)" :key="r.key" :width="r.width" :height="r.height" /></div></div>
      <Message v-else-if="error" severity="error" :closable="false">{{ error }} <Button size="small" :label="t('ui.retry')" @click="load()" /></Message>
      <EmptyState v-else-if="!items.length" icon="clock" :title="t('ui.history_empty_title')" :text="t(`ui.history_empty_${subject}`)" />
      <template v-else>
        <p class="muted hd-p">{{ t('ui.history_keep', { count: keep }) }}</p>
        <ul class="hd-list">
          <li v-for="e in items" :key="e.id">
            <Button
              :class="['hd-row', { busy: openBusy === e.id }]" variant="text" severity="secondary" :aria-label="[actionLabel(e), multi && e.locale ? langName(e.locale) : '', whoLabel(e), fmtDT(e.updatedAt)].filter(Boolean).join(', ')"
              @click="show(e)"
            >
              <span class="hd-dot" :data-a="e.action" aria-hidden="true" />
              <span class="hd-main">
                <b>{{ actionLabel(e) }}<Tag v-if="e.current && e.action !== 'delete_locale'" class="hd-now" severity="success" :value="t('ui.history_now')" /></b>
                <span class="muted"><template v-if="multi && e.locale">{{ langName(e.locale) }} · </template>{{ whoLabel(e) }} · {{ fmtDT(e.updatedAt) }}</span>
                <span v-if="shortSummary(e.summary)" class="hd-sum">{{ shortSummary(e.summary) }}</span>
              </span>
              <Icon name="chevR" size="s14" />
            </Button>
          </li>
        </ul>
        <Button v-if="items.length < total" variant="outlined" severity="secondary" :loading="more" :label="t('ui.show_more')" @click="load({ append: true })" />
      </template>
    </template>

    <template v-if="opened && opened.action !== 'delete'" #footer>
      <Button variant="outlined" severity="secondary" :label="t('ui.back')" @click="opened = null" />
      <Button v-if="canRestore && restorable && !sameAsNow" :loading="restoring" :label="t('ui.history_restore')" @click="restore" />
    </template>
  </Drawer>
</template>

<style scoped>
.hd-lang { display: flex; margin-bottom: 8px; }
.hd-lang :deep(.p-togglebutton) { flex: 1; min-height: 44px; }
.hd-back { align-self: flex-start; margin: -6px 0 -6px -8px; }
.hd-lead { margin: 0; color: var(--ink-2); font-size: var(--t-sm); }
.hd-h { margin: 0 0 4px; font-size: var(--t-sm); font-weight: 650; }
.hd-p { margin: 0 0 8px; font-size: var(--t-sm); }
.hd-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--hair-2); }
.hd-list li { border-bottom: 1px solid var(--hair-2); }
.hd-row.p-button { display: grid; grid-template-columns: 10px 1fr 16px; gap: 12px; align-items: center; width: 100%; height: auto; padding: 11px 4px; text-align: left; font: inherit; color: inherit; border-radius: 4px; justify-content: stretch; }
.hd-row.busy { opacity: .6; }
.hd-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: var(--t-sm); font-weight: 400; }
.hd-main b { font-weight: 600; }
.hd-sum { color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hd-now { margin-left: 8px; }
.hd-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--hair); }
.hd-dot[data-a="publish"] { background: var(--cy); }
.hd-dot[data-a="edit"], .hd-dot[data-a="create"] { background: var(--mag); }
.hd-dot[data-a="delete"] { background: var(--red); }
</style>
