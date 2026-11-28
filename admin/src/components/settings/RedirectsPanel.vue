<script setup>
// Переадресации: old address -> new address with a code (301 permanent / 302 temporary). Saved at once, no publish step.
// Validation: address format, same address, a second redirect from the same old address, loops.
// LANGUAGE: ONE list for all languages (full addresses, an English one starts with /en/). On a site with 2+ languages every row carries a language tag
// and the list can be narrowed to one language (a select, like the other list filters); the page picker of the form lists the pages of every language.
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { api } from '@/api/index.js'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { tip } from '@/primevue/tip.js'
import { fieldPt } from '@/components/form/fieldProps.js'
import PanelError from './PanelError.vue'
import PanelLoading from './PanelLoading.vue'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { usePageOptions } from '@/components/form/usePageOptions.js'
import { app, can } from '@/stores/app.js'
import { isMulti, pathPrefix, tag } from '@/utils/locales.js'
import { REDIRECT_CODES } from '@/schema/settings.js'
import { fmtD } from '@/utils/format.js'
import { t } from '@/i18n/index.js'

const toast = useToast()
const confirm = useConfirm()
const pages = usePageOptions()
const multi = computed(() => isMulti())
const lang = ref('') // '' = every language
// pages of every language for the picker of the form (multilingual sites): [{ code, name, pages:[{ value, label }] }]
const pageGroups = ref([])
async function loadGroups() {
  if (!isMulti()) return
  try {
    pageGroups.value = await Promise.all(app.languages.list.map(async (l) => ({
      code: l.code, name: l.name,
      pages: (await api.pages.list({ locale: l.code })).filter((p) => p.translated).map((p) => ({ value: p.url, label: p.title })),
    })))
  } catch (e) { pageGroups.value = [] }
}
const prefixes = computed(() => app.languages.list.filter((l) => pathPrefix(l.code)).map((l) => pathPrefix(l.code) + '/…').join(', '))

const rows = ref([])
const loading = ref(true)
const loadError = ref('')
const q = ref('')

const dlg = reactive({ open: false, id: null, from: '', to: '', code: '301' })
const touched = reactive({ from: false, to: false })
const submitted = ref(false)
const saving = ref(false)
const serverError = ref('')

async function load() {
  try { rows.value = await api.settings.listRedirects(); loadError.value = '' } catch (e) { loadError.value = e.message || t('integrations.rd_load_failed') } finally { loading.value = false }
}
onMounted(() => { load(); loadGroups() })

const byLang = computed(() => (lang.value ? rows.value.filter((r) => r.locale === lang.value) : rows.value))
const shown = computed(() => {
  const needle = q.value.trim().toLowerCase()
  return needle ? byLang.value.filter((r) => `${r.from} ${r.to}`.toLowerCase().includes(needle)) : byLang.value
})
const resetFilters = () => { q.value = ''; lang.value = '' }
const canEdit = computed(() => can('set:redirects', 'edit'))
// the language filter: «all» is the value '' (the #value slot reads our model, Select shows no label for '')
const langOptions = computed(() => [{ code: '', name: t('integrations.all_languages') }, ...app.languages.list])
const langLabel = computed(() => (langOptions.value.find((l) => l.code === lang.value) || langOptions.value[0]).name)
const pickLang = (v) => { if (String(v ?? '') !== lang.value) lang.value = String(v ?? '') } // Select announces the same option again as a change
const codeOptions = REDIRECT_CODES.map((c) => ({ value: String(c[0]), label: c[1] }))
const pickCode = (v) => { if (v != null && v !== dlg.code) dlg.code = v }
const rowClick = (event) => { if (canEdit.value) openEdit(event.data) }
const codeLabel = (c) => (REDIRECT_CODES.find((x) => x[0] === Number(c)) || [c, c])[1]

function normalize(v) { return String(v || '').trim() }
/** Messages for the open form: { from, to }. */
const errors = computed(() => {
  const from = normalize(dlg.from)
  const to = normalize(dlg.to)
  const e = { from: '', to: '' }
  if (!from) e.from = t('integrations.rd_err_from_required')
  else if (!from.startsWith('/')) e.from = t('integrations.rd_err_from_slash')
  else if (/\s/.test(from)) e.from = t('integrations.rd_err_from_space')
  else if (rows.value.some((r) => r.id !== dlg.id && r.from === from)) e.from = t('integrations.rd_err_from_exists')
  if (!to) e.to = t('integrations.rd_err_to_required')
  else if (!/^(\/|https?:\/\/)\S*$/i.test(to)) e.to = t('integrations.rd_err_to_format')
  else if (from && to === from) e.to = t('integrations.rd_err_same')
  else if (from && !e.from && loops(from, to)) e.to = t('integrations.rd_err_loop')
  return e
})
// follow the chain new -> (its own redirect) -> ... ; reaching the old address means a loop
function loops(from, to) {
  const next = new Map(rows.value.filter((r) => r.id !== dlg.id).map((r) => [r.from, r.to]))
  let cur = to
  for (let i = 0; i < 12 && next.has(cur); i++) {
    cur = next.get(cur)
    if (cur === from) return true
  }
  return false
}
const showErr = (k) => (touched[k] || submitted.value ? errors.value[k] : '')

function openNew() {
  Object.assign(dlg, { open: true, id: null, from: '', to: '', code: '301' })
  Object.assign(touched, { from: false, to: false })
  submitted.value = false
  serverError.value = ''
}
function openEdit(r) {
  Object.assign(dlg, { open: true, id: r.id, from: r.from, to: r.to, code: String(r.code) })
  Object.assign(touched, { from: true, to: true })
  submitted.value = false
  serverError.value = ''
}
// «Страница сайта»: a one-shot picker. The choice is put in a local model first, then the address takes it, and on the NEXT tick the model is cleared, so choosing the same page again is announced again
const pagePick = ref(null)
const pageFlat = computed(() => pages.value.map((p) => ({ value: p.value, label: `${p.label} — ${p.value}` })))
const pageGrouped = computed(() => pageGroups.value.map((g) => ({ name: g.name, pages: g.pages.map((p) => ({ value: p.value, label: `${p.label} — ${p.value}` })) })))
async function pickPage(value) {
  if (value == null || value === '') return
  pagePick.value = value
  dlg.to = value
  touched.to = true
  await nextTick()
  pagePick.value = null
}
const layer = useLayer({ close: () => { dlg.open = false }, initial: '#rd-from', restoreFocus: false })

async function save() {
  submitted.value = true
  serverError.value = ''
  if (errors.value.from || errors.value.to) return
  saving.value = true
  const body = { from: normalize(dlg.from), to: normalize(dlg.to), code: Number(dlg.code) }
  try {
    if (dlg.id) await api.settings.updateRedirect(dlg.id, body)
    else await api.settings.createRedirect(body)
    dlg.open = false
    await load()
    toast.show(dlg.id ? t('integrations.rd_saved') : t('integrations.rd_added'))
  } catch (e) {
    serverError.value = e.message || t('integrations.save_failed')
  } finally {
    saving.value = false
  }
}

async function remove(r) {
  const ok = await confirm({
    title: t('integrations.rd_delete_title'),
    message: t('integrations.rd_delete_message', { from: r.from, to: r.to }),
    confirmLabel: t('integrations.btn_delete'), danger: true,
  })
  if (!ok) return
  try {
    await api.settings.removeRedirect(r.id)
    await load()
    toast.show(t('integrations.rd_removed'), {
      undoLabel: t('integrations.toast_undo'),
      undo: async () => { try { await api.settings.createRedirect({ from: r.from, to: r.to, code: r.code }); await load() } catch (e) { toast.error(e.message) } },
    })
  } catch (e) {
    toast.error(e.message || t('integrations.delete_failed'))
  }
}
const clickRow = () => 'click' // the row opens on a click: the pointer shows it
</script>
<template>
  <Card class="st-card rd" role="region" aria-labelledby="rd-h">
    <template #content>
      <div class="rd-intro">
        <h2 id="rd-h">{{ t('integrations.rd_title') }}</h2>
        <p class="d">{{ t('integrations.rd_intro') }}</p>
      </div>
      <div class="st-tools">
        <IconField class="st-search">
          <InputIcon><Icon name="search" size="s16" /></InputIcon>
          <label class="sr" for="rd-q">{{ t('integrations.rd_search_label') }}</label>
          <InputText id="rd-q" v-model="q" type="search" :placeholder="t('integrations.rd_search_ph')" autocomplete="off" fluid />
        </IconField>
        <Select
          v-if="multi" class="st-filter" :model-value="lang" :options="langOptions" option-label="name" option-value="code" :aria-label="t('integrations.language')" append-to="body"
          @update:model-value="pickLang"
        >
          <template #value>{{ langLabel }}</template>
        </Select>
        <span class="grow num st-count">{{ t('integrations.rd_count', { count: byLang.length }) }}</span>
        <Button v-if="canEdit" type="button" :label="t('integrations.btn_add')" @click="openNew">
          <template #icon="slot"><Icon :class="slot.class" name="plus" size="s16" /></template>
        </Button>
      </div>

      <PanelLoading v-if="loading" :rows="4" />
      <div v-else-if="loadError" class="rd-pad"><PanelError :text="loadError" :retry-label="t('integrations.btn_retry')" @retry="load" /></div>
      <AdaptiveTable v-else-if="shown.length" :value="shown" data-key="id" :row-class="clickRow" size="small" :table-props="{ 'aria-label': t('integrations.rd_table_aria') }" @row-click="rowClick">
        <Column v-if="multi" :header="t('integrations.language')" class="nw rd-lg">
          <template #body="{ data: r }"><Tag severity="secondary" :value="tag(r.locale)" /></template>
        </Column>
        <Column :header="t('integrations.rd_col_old')" class="rd-url">
          <template #body="{ data: r }">{{ r.from }}</template>
        </Column>
        <Column :header="t('integrations.rd_col_new')" class="rd-url">
          <template #body="{ data: r }"><Icon name="chevR" size="s14" class="rd-arrow" />{{ r.to }}</template>
        </Column>
        <Column :header="t('integrations.rd_col_type')" class="nw">
          <template #body="{ data: r }"><Tag v-tooltip.top="tip(codeLabel(r.code))" severity="secondary" :value="t(Number(r.code) === 301 ? 'integrations.rd_chip_permanent' : 'integrations.rd_chip_temporary', { code: r.code })" /></template>
        </Column>
        <Column :header="t('integrations.rd_col_added')" class="nw num muted">
          <template #body="{ data: r }">{{ fmtD(r.createdAt) }}</template>
        </Column>
        <Column class="nw rd-acts">
          <template #header><span class="sr">{{ t('integrations.actions') }}</span></template>
          <template #body="{ data: r }">
            <span class="rd-btns" @click.stop>
              <Button v-if="canEdit" v-tooltip.bottom="tip(t('integrations.btn_edit'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_edit_aria', { path: r.from })" @click="openEdit(r)">
                <template #icon="slot"><Icon :class="slot.class" name="edit" size="s14" /></template>
              </Button>
              <Button v-if="can('set:redirects', 'delete')" v-tooltip.bottom="tip(t('integrations.btn_delete'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_delete_aria', { path: r.from })" @click="remove(r)">
                <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
              </Button>
            </span>
          </template>
        </Column>
        <template #card="{ data: r }">
          <div class="rd-card click" @click="rowClick({ data: r })">
            <div class="rd-card-top">
              <span class="rd-card-tags">
                <Tag v-if="multi" severity="secondary" :value="tag(r.locale)" />
                <Tag severity="secondary" :value="t(Number(r.code) === 301 ? 'integrations.rd_chip_permanent' : 'integrations.rd_chip_temporary', { code: r.code })" />
              </span>
              <span class="rd-btns" @click.stop>
                <Button v-if="canEdit" type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_edit_aria', { path: r.from })" @click="openEdit(r)">
                  <template #icon="slot"><Icon :class="slot.class" name="edit" size="s14" /></template>
                </Button>
                <Button v-if="can('set:redirects', 'delete')" type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_delete_aria', { path: r.from })" @click="remove(r)">
                  <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
                </Button>
              </span>
            </div>
            <div class="rd-url">{{ r.from }}</div>
            <div class="rd-url"><Icon name="chevR" size="s14" class="rd-arrow" />{{ r.to }}</div>
            <div class="muted num rd-card-d">{{ t('integrations.rd_col_added') }}: {{ fmtD(r.createdAt) }}</div>
          </div>
        </template>
      </AdaptiveTable>
      <EmptyState v-else-if="rows.length" icon="search" :title="lang && !q.trim() ? t('integrations.rd_none_lang_title') : t('integrations.rd_no_match_title')" :text="lang && !q.trim() ? t('integrations.rd_none_lang_text') : t('integrations.search_check_text')">
        <Button type="button" variant="outlined" severity="secondary" :label="lang ? t('integrations.rd_show_all') : t('integrations.btn_reset_search')" @click="resetFilters" />
      </EmptyState>
      <EmptyState v-else icon="swap" :title="t('integrations.rd_empty_title')" :text="t('integrations.rd_empty_text')">
        <Button v-if="canEdit" type="button" :label="t('integrations.rd_add_btn')" @click="openNew">
          <template #icon="slot"><Icon :class="slot.class" name="plus" size="s16" /></template>
        </Button>
      </EmptyState>
    </template>
  </Card>

  <Dialog
    :visible="dlg.open" modal dismissable-mask :header="dlg.id ? t('integrations.rd_modal_edit') : t('integrations.rd_modal_new')" :style="{ width: '560px' }"
    :close-on-escape="false" v-bind="layer.bind" @update:visible="(v) => !v && (dlg.open = false)"
  >
    <form id="rd-form" class="rd-form" novalidate @submit.prevent="save">
      <div :class="['field', { 'is-error': !!showErr('from') }]">
        <div class="lbl"><label for="rd-from">{{ t('integrations.rd_col_old') }}</label></div>
        <InputText id="rd-from" v-model="dlg.from" type="text" placeholder="/old-page" autocomplete="off" maxlength="120" fluid aria-describedby="rd-from-h" :invalid="!!showErr('from')" :aria-invalid="showErr('from') ? 'true' : undefined" @blur="touched.from = true" />
        <div id="rd-from-h" class="help">{{ t('integrations.rd_from_help') }}<template v-if="multi"> {{ t('integrations.rd_from_prefix_note', { prefixes }) }}</template></div>
        <div v-if="showErr('from')" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ showErr('from') }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': !!showErr('to') }]">
        <div class="lbl"><label for="rd-to">{{ t('integrations.rd_col_new') }}</label></div>
        <InputText id="rd-to" v-model="dlg.to" type="text" placeholder="/new-page" autocomplete="off" maxlength="160" fluid :invalid="!!showErr('to')" :aria-invalid="showErr('to') ? 'true' : undefined" @blur="touched.to = true" />
        <div class="rd-pick">
          <label id="rd-page_l" class="muted rd-pick-l" for="rd-page">{{ t('integrations.rd_pick_label') }}</label>
          <Select
            v-if="multi" label-id="rd-page" aria-labelledby="rd-page_l" :model-value="pagePick" :options="pageGrouped" option-label="label" option-value="value" option-group-label="name" option-group-children="pages"
            :placeholder="t('integrations.rd_pick_option')" filter append-to="body" scroll-height="50vh" class="rd-pick-s" @update:model-value="pickPage"
          />
          <Select
            v-else label-id="rd-page" aria-labelledby="rd-page_l" :model-value="pagePick" :options="pageFlat" option-label="label" option-value="value"
            :placeholder="t('integrations.rd_pick_option')" filter append-to="body" scroll-height="50vh" class="rd-pick-s" @update:model-value="pickPage"
          />
        </div>
        <div v-if="showErr('to')" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ showErr('to') }}</Message></div>
      </div>
      <div class="field">
        <div class="lbl"><label id="rd-code_l" for="rd-code">{{ t('integrations.rd_col_type') }}</label></div>
        <Select
          label-id="rd-code" aria-labelledby="rd-code_l" :model-value="dlg.code" :options="codeOptions" option-label="label" option-value="value" append-to="body" fluid
          :pt="fieldPt('select', 'rd-code', true, '')" @update:model-value="pickCode"
        />
        <div id="rd-code_h" class="help">{{ t('integrations.rd_code_help') }}</div>
      </div>
      <Message v-if="serverError" severity="error" :closable="false">
        <template #icon><Icon name="alert" size="s16" /></template>
        {{ serverError }}
      </Message>
    </form>
    <template #footer>
      <Button type="button" variant="outlined" severity="secondary" :label="t('integrations.btn_cancel')" @click="dlg.open = false" />
      <Button type="submit" form="rd-form" :loading="saving" :label="t('integrations.btn_save')" />
    </template>
  </Dialog>
</template>

<style scoped>
.rd{margin-bottom:16px}
.rd :deep(.p-card-body){padding:0}
.rd-intro{padding:20px 22px 12px}
.rd-intro h2{font-size:var(--t-md);font-weight:650;margin:0 0 2px}
.rd-intro .d{color:var(--ink-2);font-size:var(--t-sm);max-width:64ch;margin:0}
.rd-pad{padding:14px}
.st-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:0 22px 12px}
.st-search{flex:1 1 220px;min-width:0;max-width:340px}
.st-filter{flex:0 1 200px;min-width:0}
.st-count{margin-left:auto;font-size:var(--t-sm);color:var(--ink-2)}
.rd :deep(.p-datatable){padding:0 12px 8px}
.rd :deep(tr.click){cursor:pointer}
.rd-lg{width:64px}
.rd-url{font-variant-numeric:tabular-nums;word-break:break-all}
.rd-arrow{color:var(--ink-3);margin-right:6px;vertical-align:-2px}
.rd-acts{text-align:right}
.rd-btns{display:inline-flex;gap:2px}
.rd-card{display:flex;flex-direction:column;gap:4px;cursor:pointer}
.rd-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.rd-card-tags{display:inline-flex;gap:6px}
.rd-card-d{font-size:var(--t-sm)}
.rd-form{display:flex;flex-direction:column}
.rd-form .field{margin:0 -12px}
.rd-pick{margin-top:2px;display:flex;align-items:center;gap:8px}
.rd-pick-l{font-size:var(--t-sm);white-space:nowrap}
.rd-pick-s{flex:1;min-width:0}
@media (max-width:767px){
  .rd-intro{padding:12px 12px 8px}
  .st-tools{padding:0 12px 10px}
  .st-search,.st-filter{flex:1 1 100%;max-width:none}
  .st-count{margin-left:0;flex:1}
  .rd :deep(.p-dataview){padding:0 12px 12px}
  .rd-pick{flex-direction:column;align-items:stretch}
}
</style>
