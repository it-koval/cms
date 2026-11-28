<script setup>
// SEO → «Правила адресов»: titles, descriptions and indexing for ANY address of the site, including those no page of the CMS lives at (a catalogue, a form, a service page).
// A rule laid over an address beats the SEO of the page that answers there, but only in the fields it fills in. Saved at once, no publish step.
// Two parts: the list of rules (search, a drawer to create / change) and «Проверить адрес» (what the address answers and which rule or page each tag comes from).
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '@/api/index.js'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import Drawer from 'primevue/drawer'
import IconField from 'primevue/iconfield'
import InputGroup from 'primevue/inputgroup'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import Icon from '@/components/ui/Icon.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { tip } from '@/primevue/tip.js'
import { fieldAria, fieldPt } from '@/components/form/fieldProps.js'
import PanelError from './PanelError.vue'
import PanelLoading from './PanelLoading.vue'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { app, can } from '@/stores/app.js'
import { isMulti, tag } from '@/utils/locales.js'
import { t } from '@/i18n/index.js'

const toast = useToast()
const confirm = useConfirm()
const multi = computed(() => isMulti())
const canEdit = computed(() => can('set:seo', 'edit'))

const ROBOTS = [
  ['', t('integrations.seo_robots_default')],
  ['index,follow', t('integrations.seo_robots_index_follow')],
  ['index,nofollow', t('integrations.seo_robots_index_nofollow')],
  ['noindex,follow', t('integrations.seo_robots_noindex_follow')],
  ['noindex,nofollow', t('integrations.seo_robots_noindex_nofollow')],
]
const robotOptions = ROBOTS.map((r) => ({ value: r[0], label: r[1] }))
const robotsLabel = (v) => (ROBOTS.find((r) => r[0] === v) || ['', v])[1]
const SOURCES = { rule: t('integrations.seo_source_rule'), page: t('integrations.seo_source_page'), title: t('integrations.seo_source_title'), none: t('integrations.seo_source_none') }
const TAGS = [['title', t('integrations.seo_tag_title')], ['description', t('integrations.seo_tag_description')], ['robots', t('integrations.seo_tag_robots')], ['canonical', t('integrations.seo_tag_canonical')], ['ogImage', t('integrations.seo_tag_og_image')]]

const rows = ref([])
const loading = ref(true)
const loadError = ref('')
const q = ref('')

async function load() {
  try { rows.value = await api.settings.listSeoRules(); loadError.value = '' } catch (e) { loadError.value = e.message || t('integrations.seo_load_failed') } finally { loading.value = false }
}
onMounted(load)

const shown = computed(() => {
  const needle = q.value.trim().toLowerCase()
  return needle ? rows.value.filter((r) => `${r.path} ${r.title} ${r.description}`.toLowerCase().includes(needle)) : rows.value
})

/** What a rule sets, as short words for the list. */
function sets(r) {
  const out = []
  if (r.title) out.push(t('integrations.seo_sets_title'))
  if (r.description) out.push(t('integrations.seo_sets_description'))
  if (r.robots) out.push(r.robots.startsWith('noindex') ? t('integrations.seo_sets_hidden') : t('integrations.seo_sets_indexing'))
  if (r.canonical) out.push(t('integrations.seo_sets_canonical'))
  if (r.ogImage) out.push(t('integrations.seo_sets_image'))
  return out
}

/* ---- the form ---- */
const MATCHES = [{ value: 'exact', label: t('integrations.seo_match_exact') }, { value: 'prefix', label: t('integrations.seo_match_prefix') }]
// a language «for all» / «the main one» is the value '' (Select of PrimeVue shows no label for it by itself: the #value slot reads our model)
const localeOptions = computed(() => [{ code: '', name: t('integrations.all_languages') }, ...app.languages.list])
const checkLocaleOptions = computed(() => [{ code: '', name: t('integrations.main_language') }, ...app.languages.list])
const nameIn = (options, code) => (options.find((o) => o.code === code) || options[0]).name
// the controls announce a pick of the same option again as a change (SelectButton also turns a click on the chosen one into `null`): nothing to take then
const pickMatch = (v) => { if (v != null && v !== dlg.match) dlg.match = v }
const pickLocale = (v) => { if (v != null && v !== dlg.locale) dlg.locale = v }
const pickRobots = (v) => { if (v != null && v !== dlg.robots) dlg.robots = v }
const pickCheckLocale = (v) => { if (v != null && v !== checkLocale.value) checkLocale.value = v }
const onActive = (v) => { if (!!v !== !!dlg.active) dlg.active = !!v } // ToggleSwitch keeps its own copy of the value
const layer = useLayer({ close: () => { dlg.open = false }, initial: '#seo-path', scrollLock: true })
const ruleRowClass = (r) => ({ click: true, 'seo-off': !r.active })
const rowClick = (event) => openEdit(event.data)
const blank = () => ({ id: null, path: '', match: 'exact', locale: '', title: '', description: '', robots: '', canonical: '', ogImage: '', active: true })
const dlg = reactive({ open: false, ...blank() })
const fieldErrors = ref({})
const serverError = ref('')
const saving = ref(false)

function openNew(path = '') {
  Object.assign(dlg, blank(), { open: true, path })
  fieldErrors.value = {}
  serverError.value = ''
}
function openEdit(r) {
  Object.assign(dlg, blank(), { ...r, locale: r.locale || '', open: true })
  fieldErrors.value = {}
  serverError.value = ''
}

async function save() {
  serverError.value = ''
  fieldErrors.value = {}
  saving.value = true
  const { id, open, ...rest } = dlg
  const body = { ...rest, locale: rest.locale || null }
  try {
    if (id) await api.settings.updateSeoRule(id, body)
    else await api.settings.createSeoRule(body)
    dlg.open = false
    await load()
    toast.show(id ? t('integrations.seo_saved') : t('integrations.seo_added'))
    if (verdict.value) runCheck(verdict.value.path) // the answer under the list follows the change
  } catch (e) {
    if (e.details && typeof e.details === 'object' && !Array.isArray(e.details)) fieldErrors.value = e.details
    else serverError.value = e.message || t('integrations.save_failed')
  } finally {
    saving.value = false
  }
}

async function toggle(r) {
  try {
    await api.settings.updateSeoRule(r.id, { active: !r.active })
    await load()
    toast.show(r.active ? t('integrations.seo_off_toast') : t('integrations.seo_on_toast'))
  } catch (e) { toast.error(e.message || t('integrations.seo_toggle_failed')) }
}

async function remove(r) {
  const ok = await confirm({
    title: t('integrations.seo_delete_title'),
    message: t('integrations.seo_delete_message', { path: r.path }),
    confirmLabel: t('integrations.btn_delete'), danger: true,
  })
  if (!ok) return
  try {
    await api.settings.removeSeoRule(r.id)
    await load()
    toast.show(t('integrations.seo_removed'), {
      undoLabel: t('integrations.toast_undo'),
      undo: async () => {
        try {
          const { id, createdAt, updatedAt, ...body } = r
          await api.settings.createSeoRule(body)
          await load()
        } catch (e) { toast.error(e.message) }
      },
    })
  } catch (e) { toast.error(e.message || t('integrations.delete_failed')) }
}

/* ---- «Проверить адрес» ---- */
const checkPath = ref('')
const checkLocale = ref('')
const verdict = ref(null)
const checking = ref(false)
const checkError = ref('')

async function runCheck(path = checkPath.value) {
  const p = String(path || '').trim()
  if (!p) { checkError.value = t('integrations.seo_check_required'); verdict.value = null; return }
  checking.value = true
  checkError.value = ''
  try {
    verdict.value = await api.settings.checkSeoAddress({ path: p, locale: checkLocale.value || undefined })
    checkPath.value = verdict.value.path
  } catch (e) {
    verdict.value = null
    checkError.value = (e.details && e.details.path) || e.message || t('integrations.seo_check_failed')
  } finally {
    checking.value = false
  }
}
const kindIcon = { page: 'doc', route: 'globe', redirect: 'swap', missing: 'alert' }
const ruleAt = (id) => rows.value.find((r) => r.id === id)
const ruleChip = (r) => t(`integrations.seo_rule_${r.match === 'prefix' ? 'prefix' : 'exact'}_${r.winner ? 'wins' : 'covered'}`, { path: r.path })
</script>
<template>
  <Card class="st-card seo" role="region" aria-labelledby="seo-h">
    <template #content>
      <div class="seo-intro">
        <h2 id="seo-h">{{ t('integrations.seo_title') }}</h2>
        <p class="d">{{ t('integrations.seo_intro') }}</p>
      </div>

      <div class="seo-check">
        <form class="seo-check-f" novalidate @submit.prevent="runCheck()">
          <div class="field">
            <div class="lbl"><label for="seo-chk">{{ t('integrations.seo_check_label') }}</label></div>
            <InputGroup class="seo-check-r">
              <InputText id="seo-chk" v-model="checkPath" type="text" placeholder="/catalog" autocomplete="off" maxlength="500" aria-describedby="seo-chk-h" />
              <Select
                v-if="multi" :model-value="checkLocale" :options="checkLocaleOptions" option-label="name" option-value="code" :aria-label="t('integrations.language')" append-to="body"
                @update:model-value="pickCheckLocale"
              >
                <template #value>{{ nameIn(checkLocaleOptions, checkLocale) }}</template>
              </Select>
              <Button type="submit" variant="outlined" severity="secondary" :loading="checking" :label="t('integrations.seo_check_btn')">
                <template #icon="slot"><Icon :class="slot.class" name="search" size="s16" /></template>
              </Button>
            </InputGroup>
            <div id="seo-chk-h" class="help">{{ t('integrations.seo_check_help') }}</div>
            <div v-if="checkError" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ checkError }}</Message></div>
          </div>
        </form>

        <div v-if="verdict" class="seo-res" aria-live="polite">
          <Message :severity="verdict.answer.kind === 'missing' ? 'error' : 'info'" :closable="false" :pt="{ root: { role: 'presentation', 'aria-live': 'off' } }">
            <template #icon><Icon :name="kindIcon[verdict.answer.kind] || 'info'" size="s16" /></template>
            <b class="num">{{ verdict.answer.status }}</b> · {{ verdict.answer.label }}
          </Message>
          <AdaptiveTable v-if="verdict.meta" class="seo-meta" :value="TAGS.map((g) => ({ key: g[0], label: g[1], value: verdict.meta[g[0]].value, source: verdict.meta[g[0]].source }))" data-key="key" size="small" :table-props="{ 'aria-label': t('integrations.seo_tags_aria') }">
            <Column :header="t('integrations.seo_col_tag')" class="nw">
              <template #body="{ data: g }">{{ g.label }}</template>
            </Column>
            <Column :header="t('integrations.seo_col_result')" class="seo-val">
              <template #body="{ data: g }">{{ g.value ? (g.key === 'robots' ? robotsLabel(g.value) + ' (' + g.value + ')' : g.value) : '—' }}</template>
            </Column>
            <Column :header="t('integrations.seo_col_source')" class="nw">
              <template #body="{ data: g }"><Tag :severity="g.source === 'rule' ? 'success' : 'secondary'" :value="SOURCES[g.source]" /></template>
            </Column>
            <template #card="{ data: g }">
              <div class="seo-mc">
                <div class="seo-mc-top"><b>{{ g.label }}</b><Tag :severity="g.source === 'rule' ? 'success' : 'secondary'" :value="SOURCES[g.source]" /></div>
                <div class="seo-val">{{ g.value ? (g.key === 'robots' ? robotsLabel(g.value) + ' (' + g.value + ')' : g.value) : '—' }}</div>
              </div>
            </template>
          </AdaptiveTable>
          <div v-if="verdict.rules.length" class="seo-rl">
            <span class="muted">{{ t('integrations.seo_rules_match') }}</span>
            <template v-for="r in verdict.rules" :key="r.id">
              <Button v-if="ruleAt(r.id)" type="button" size="small" variant="outlined" rounded class="seo-rc" :label="ruleChip(r)" @click="openEdit(ruleAt(r.id))" />
            </template>
          </div>
          <div v-else-if="verdict.answer.kind !== 'redirect' && verdict.answer.kind !== 'missing'" class="seo-rl">
            <span class="muted">{{ t('integrations.seo_no_rules_here') }}</span>
            <Button v-if="canEdit" type="button" size="small" variant="outlined" severity="secondary" :label="t('integrations.seo_create_rule')" @click="openNew(verdict.path)">
              <template #icon="slot"><Icon :class="slot.class" name="plus" size="s14" /></template>
            </Button>
          </div>
        </div>
      </div>

      <div class="st-tools">
        <IconField class="st-search">
          <InputIcon><Icon name="search" size="s16" /></InputIcon>
          <label class="sr" for="seo-q">{{ t('integrations.seo_search_label') }}</label>
          <InputText id="seo-q" v-model="q" type="search" :placeholder="t('integrations.seo_search_ph')" autocomplete="off" fluid />
        </IconField>
        <span class="grow num st-count">{{ t('integrations.seo_count', { count: rows.length }) }}</span>
        <Button v-if="canEdit" type="button" :label="t('integrations.btn_add')" @click="openNew()">
          <template #icon="slot"><Icon :class="slot.class" name="plus" size="s16" /></template>
        </Button>
      </div>

      <PanelLoading v-if="loading" :rows="4" />
      <div v-else-if="loadError" class="seo-pad"><PanelError :text="loadError" :retry-label="t('integrations.btn_retry')" @retry="load" /></div>
      <AdaptiveTable v-else-if="shown.length" class="seo-list" :value="shown" data-key="id" :row-class="ruleRowClass" size="small" :table-props="{ 'aria-label': t('integrations.seo_table_aria') }" @row-click="rowClick">
        <Column v-if="multi" :header="t('integrations.language')" class="nw seo-lg">
          <template #body="{ data: r }"><Tag severity="secondary" :value="r.locale ? tag(r.locale) : t('integrations.seo_all')" /></template>
        </Column>
        <Column :header="t('integrations.address')" class="seo-url">
          <template #body="{ data: r }">{{ r.path }}<span v-if="r.match === 'prefix'" class="muted"> {{ t('integrations.seo_and_inside') }}</span><div v-if="r.title" class="seo-t">{{ r.title }}</div></template>
        </Column>
        <Column :header="t('integrations.seo_col_sets')" class="seo-sets">
          <template #body="{ data: r }">{{ sets(r).join(', ') }}</template>
        </Column>
        <Column :header="t('integrations.seo_col_state')" class="nw">
          <template #body="{ data: r }"><Tag :severity="r.active ? 'success' : 'secondary'" :value="r.active ? t('integrations.seo_state_active') : t('integrations.seo_state_off')" /></template>
        </Column>
        <Column class="nw seo-acts">
          <template #header><span class="sr">{{ t('integrations.actions') }}</span></template>
          <template #body="{ data: r }">
            <span class="seo-btns" @click.stop>
              <Button v-if="canEdit" v-tooltip.bottom="tip(r.active ? t('integrations.seo_turn_off') : t('integrations.seo_turn_on'))" type="button" variant="text" severity="secondary" size="small" :aria-label="r.active ? t('integrations.seo_turn_off_aria', { path: r.path }) : t('integrations.seo_turn_on_aria', { path: r.path })" @click="toggle(r)">
                <template #icon="slot"><Icon :class="slot.class" :name="r.active ? 'eyeOff' : 'eye'" size="s14" /></template>
              </Button>
              <Button v-tooltip.bottom="tip(t('integrations.btn_edit'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_edit_aria', { path: r.path })" @click="openEdit(r)">
                <template #icon="slot"><Icon :class="slot.class" name="edit" size="s14" /></template>
              </Button>
              <Button v-if="can('set:seo', 'delete')" v-tooltip.bottom="tip(t('integrations.btn_delete'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_delete_aria', { path: r.path })" @click="remove(r)">
                <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
              </Button>
            </span>
          </template>
        </Column>
        <template #card="{ data: r }">
          <div :class="['seo-card', 'click', { 'seo-off': !r.active }]" @click="openEdit(r)">
            <div class="seo-card-top">
              <span class="seo-card-tags">
                <Tag v-if="multi" severity="secondary" :value="r.locale ? tag(r.locale) : t('integrations.seo_all')" />
                <Tag :severity="r.active ? 'success' : 'secondary'" :value="r.active ? t('integrations.seo_state_active') : t('integrations.seo_state_off')" />
              </span>
              <span class="seo-btns" @click.stop>
                <Button v-if="canEdit" type="button" variant="text" severity="secondary" size="small" :aria-label="r.active ? t('integrations.seo_turn_off_aria', { path: r.path }) : t('integrations.seo_turn_on_aria', { path: r.path })" @click="toggle(r)">
                  <template #icon="slot"><Icon :class="slot.class" :name="r.active ? 'eyeOff' : 'eye'" size="s14" /></template>
                </Button>
                <Button type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_edit_aria', { path: r.path })" @click="openEdit(r)">
                  <template #icon="slot"><Icon :class="slot.class" name="edit" size="s14" /></template>
                </Button>
                <Button v-if="can('set:seo', 'delete')" type="button" variant="text" severity="secondary" size="small" :aria-label="t('integrations.seo_delete_aria', { path: r.path })" @click="remove(r)">
                  <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
                </Button>
              </span>
            </div>
            <div class="seo-url seo-url-c">{{ r.path }}<span v-if="r.match === 'prefix'" class="muted"> {{ t('integrations.seo_and_inside') }}</span></div>
            <div v-if="r.title" class="seo-t">{{ r.title }}</div>
            <div v-if="sets(r).length" class="seo-sets">{{ sets(r).join(', ') }}</div>
          </div>
        </template>
      </AdaptiveTable>
      <EmptyState v-else-if="rows.length" icon="search" :title="t('integrations.seo_no_match_title')" :text="t('integrations.search_check_text')">
        <Button type="button" variant="outlined" severity="secondary" :label="t('integrations.btn_reset_search')" @click="q = ''" />
      </EmptyState>
      <EmptyState v-else icon="globe" :title="t('integrations.seo_empty_title')" :text="t('integrations.seo_empty_text')">
        <Button v-if="canEdit" type="button" :label="t('integrations.seo_add_rule')" @click="openNew()">
          <template #icon="slot"><Icon :class="slot.class" name="plus" size="s16" /></template>
        </Button>
      </EmptyState>
    </template>
  </Card>

  <Drawer
    :visible="dlg.open" position="right" modal :block-scroll="true" :header="dlg.id ? t('integrations.seo_drawer_edit') : t('integrations.seo_drawer_new')" :style="{ width: 'min(520px, 100vw)' }"
    :close-on-escape="false" v-bind="layer.bind" @update:visible="(v) => !v && (dlg.open = false)"
  >
    <form id="seo-form" class="seo-form" novalidate @submit.prevent="save">
      <div :class="['field', { 'is-error': !!fieldErrors.path }]">
        <div class="lbl"><label for="seo-path">{{ t('integrations.address') }}</label></div>
        <InputText id="seo-path" v-model="dlg.path" type="text" placeholder="/catalog" autocomplete="off" maxlength="500" fluid :disabled="!canEdit" :invalid="!!fieldErrors.path" v-bind="fieldAria('seo-path', true, fieldErrors.path)" />
        <div id="seo-path_h" class="help">{{ t('integrations.seo_path_help') }}</div>
        <div v-if="fieldErrors.path" id="seo-path_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ fieldErrors.path }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': !!fieldErrors.match }]">
        <div class="lbl"><span id="seo-match_l">{{ t('integrations.seo_match_label') }}</span></div>
        <SelectButton
          id="seo-match" :model-value="dlg.match" :options="MATCHES" option-label="label" option-value="value" :allow-empty="false" :disabled="!canEdit" aria-labelledby="seo-match_l" class="seo-seg"
          @update:model-value="pickMatch"
        />
        <div class="help">{{ t('integrations.seo_match_help') }}</div>
        <div v-if="fieldErrors.match" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ fieldErrors.match }}</Message></div>
      </div>
      <div v-if="multi" class="field">
        <div class="lbl"><label id="seo-loc_l" for="seo-loc">{{ t('integrations.language') }}</label></div>
        <Select label-id="seo-loc" aria-labelledby="seo-loc_l" :model-value="dlg.locale" :options="localeOptions" option-label="name" option-value="code" append-to="body" fluid :disabled="!canEdit" @update:model-value="pickLocale">
          <template #value>{{ nameIn(localeOptions, dlg.locale) }}</template>
        </Select>
      </div>
      <div :class="['field', { 'is-error': !!fieldErrors.title }]">
        <div class="lbl"><label for="seo-title">{{ t('integrations.seo_title_label') }}</label></div>
        <InputText id="seo-title" v-model="dlg.title" type="text" autocomplete="off" maxlength="255" fluid :disabled="!canEdit" :invalid="!!fieldErrors.title" v-bind="fieldAria('seo-title', true, fieldErrors.title)" />
        <div id="seo-title_h" class="help">{{ t('integrations.seo_title_help') }}</div>
        <div v-if="fieldErrors.title" id="seo-title_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ fieldErrors.title }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': !!fieldErrors.description }]">
        <div class="lbl"><label for="seo-desc">{{ t('integrations.seo_desc_label') }}</label></div>
        <Textarea id="seo-desc" v-model="dlg.description" rows="3" maxlength="500" :auto-resize="false" fluid :disabled="!canEdit" :invalid="!!fieldErrors.description" v-bind="fieldAria('seo-desc', true, fieldErrors.description)" />
        <div id="seo-desc_h" class="help">{{ t('integrations.seo_desc_help') }}</div>
        <div v-if="fieldErrors.description" id="seo-desc_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ fieldErrors.description }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': !!fieldErrors.robots }]">
        <div class="lbl"><label id="seo-rob_l" for="seo-rob">{{ t('integrations.seo_tag_robots') }}</label></div>
        <Select
          label-id="seo-rob" aria-labelledby="seo-rob_l" :model-value="dlg.robots" :options="robotOptions" option-label="label" option-value="value" append-to="body" fluid :disabled="!canEdit"
          :invalid="!!fieldErrors.robots" :pt="fieldPt('select', 'seo-rob', false, fieldErrors.robots)" @update:model-value="pickRobots"
        >
          <template #value>{{ robotsLabel(dlg.robots) }}</template>
        </Select>
        <div v-if="fieldErrors.robots" id="seo-rob_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ fieldErrors.robots }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': !!fieldErrors.canonical }]">
        <div class="lbl"><label for="seo-can">{{ t('integrations.seo_tag_canonical') }}</label></div>
        <InputText id="seo-can" v-model="dlg.canonical" type="text" placeholder="/catalog" autocomplete="off" maxlength="512" fluid :disabled="!canEdit" :invalid="!!fieldErrors.canonical" v-bind="fieldAria('seo-can', true, fieldErrors.canonical)" />
        <div id="seo-can_h" class="help">{{ t('integrations.seo_canonical_help') }}</div>
        <div v-if="fieldErrors.canonical" id="seo-can_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ fieldErrors.canonical }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': !!fieldErrors.ogImage }]">
        <div class="lbl"><label for="seo-og">{{ t('integrations.seo_tag_og_image') }}</label></div>
        <InputText id="seo-og" v-model="dlg.ogImage" type="text" placeholder="/uploads/cover.jpg" autocomplete="off" maxlength="512" fluid :disabled="!canEdit" :invalid="!!fieldErrors.ogImage" v-bind="fieldAria('seo-og', true, fieldErrors.ogImage)" />
        <div id="seo-og_h" class="help">{{ t('integrations.seo_og_help') }}</div>
        <div v-if="fieldErrors.ogImage" id="seo-og_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ fieldErrors.ogImage }}</Message></div>
      </div>
      <div class="field">
        <span class="tgl"><ToggleSwitch input-id="seo-active" :model-value="dlg.active" :disabled="!canEdit" @update:model-value="onActive" /><label for="seo-active">{{ t('integrations.seo_active_label') }}</label></span>
        <div class="help">{{ t('integrations.seo_active_help') }}</div>
      </div>
      <Message v-if="serverError" severity="error" :closable="false">
        <template #icon><Icon name="alert" size="s16" /></template>
        {{ serverError }}
      </Message>
    </form>
    <template #footer>
      <div class="seo-foot">
        <Button type="button" variant="outlined" severity="secondary" :label="canEdit ? t('integrations.btn_cancel') : t('integrations.btn_close')" @click="dlg.open = false" />
        <Button v-if="canEdit" type="submit" form="seo-form" :loading="saving" :label="t('integrations.btn_save')" />
      </div>
    </template>
  </Drawer>
</template>

<style scoped>
.seo{margin-bottom:16px}
.seo :deep(.p-card-body){padding:0}
.seo-intro{padding:20px 22px 12px}
.seo-intro h2{font-size:var(--t-md);font-weight:650;margin:0 0 2px}
.seo-intro .d{color:var(--ink-2);font-size:var(--t-sm);max-width:70ch;margin:0}
.seo-check{padding:4px 10px 14px;border-bottom:1px solid var(--hair)}
.seo-check-r :deep(.p-inputtext){flex:1;min-width:0}
.seo-res{padding:0 12px;display:flex;flex-direction:column;gap:10px}
.seo-meta{margin:0}
.seo-val{word-break:break-word;max-width:44ch}
.seo-mc{display:flex;flex-direction:column;gap:4px}
.seo-mc-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.seo-rl{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:var(--t-sm)}
.seo-pad{padding:14px}
.st-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:12px 22px}
.st-search{flex:1 1 220px;min-width:0;max-width:340px}
.st-count{margin-left:auto;font-size:var(--t-sm);color:var(--ink-2)}
.seo-list :deep(tr.click){cursor:pointer}
.seo-list{padding:0 12px 8px}
.seo-lg{width:72px}
.seo-url{word-break:break-all}
.seo-t{color:var(--ink-2);font-size:var(--t-sm);word-break:normal}
.seo-sets{color:var(--ink-2);font-size:var(--t-sm)}
.seo-off :deep(.seo-url),.seo-list :deep(tr.seo-off td:not(:last-child)),.seo-card.seo-off .seo-url,.seo-card.seo-off .seo-sets{opacity:.6}
.seo-acts{text-align:right}
.seo-btns{display:inline-flex;gap:2px}
.seo-card{display:flex;flex-direction:column;gap:4px;cursor:pointer}
.seo-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.seo-card-tags{display:inline-flex;gap:6px}
.seo-form{display:flex;flex-direction:column}
.seo-form .field{margin:0 -12px}
.seo-seg{display:flex}
.tgl{display:inline-flex;align-items:center;gap:8px;font-size:var(--t-sm);color:var(--ink);cursor:pointer}
.tgl label{cursor:pointer}
.seo-foot{display:flex;justify-content:flex-end;gap:8px;width:100%}
@media (max-width:767px){
  .seo-intro{padding:12px 12px 8px}
  .st-tools{padding:10px 12px}
  .st-search{flex:1 1 100%;max-width:none}
  .st-count{margin-left:0;flex:1}
  .seo-list{padding:0 12px 12px}
}
</style>
