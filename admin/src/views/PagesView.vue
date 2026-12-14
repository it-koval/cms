<script setup>
// «Страницы»: the page tree (expand / collapse), search and filters (template, status), the row menu
// (Открыть, Настройки страницы, Добавить дочернюю страницу, Опубликовать / Снять с публикации, Удалить) and «Новая страница».
// Every page (products and articles too) opens in the page editor. `?template=product` opens the list already filtered by that template (the rail links «Товары» / «Статьи блога»,
// the old product / article collections and Настройки → «Шаблоны» lead here). A template with a card (product, article) is shown as a FLAT list: thumb, parent page, date or the switch that lists the page in its parent's list («В каталоге»),
// and the button «Добавить статью» / «Добавить товар» instead of «Новая страница».
// The list works in the CONTENT LANGUAGE (app.locale): rows describe that language's version; a page without one has status 'missing' («Нет перевода»).
// New pages are always born in the main language (api.pages.create); the content language then switches to it.
// On a multilingual site every row shows one chip per language (LangChips: click = open that language), the «Перевод» filter finds pages without a version
// or with unpublished work in any language, and the row menu names the language it acts on («Опубликовать английскую версию», «Удалить английскую версию»).
// A one-language site looks and works exactly as before.
// STRUCTURE («Изменить структуру»): the page tree as a SortableTree — drag a page by its handle (or Alt + arrows) under another page or to another place; each move is saved at once (api.pages.tree) and can be undone.
// The same template rules as «Настройки страницы» say where a page may go (canPlace), the home page stays first, and the server checks them again.
// RIGHTS: the list shows only the pages whose template the role may see (an author sees articles only: such a list is flat, its parent pages are not his); «Новая страница» and the child / settings / list-switch actions
// need «Править», publishing and unpublishing «Публиковать», both deletes «Удалять» (each judged for the template of the row); a version that waits for publication wears a «Ждёт публикации» chip.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import ToggleSwitch from 'primevue/toggleswitch'
import { t, collator, formatDate } from '@/i18n/index.js'
import { api, isConflict } from '@/api/index.js'
import { thumbUrl } from '@/utils/media.js'
import { app, can } from '@/stores/app.js'
import { isMain, isMulti, withLang } from '@/utils/locales.js'
import { vp } from '@/utils/viewport.js'
import Icon from '@/components/ui/Icon.vue'
import FilterSheet from '@/components/ui/FilterSheet.vue'
import ActionMenu from '@/components/ui/ActionMenu.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import { tip } from '@/primevue/tip.js'
import EmptyState from '@/components/ui/EmptyState.vue'
import SchemaEmptyNote from '@/components/ui/SchemaEmptyNote.vue'
import Skeleton from 'primevue/skeleton'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { fmtPageUpdated } from '@/utils/format.js'
import NewPageDialog from '@/components/pages/NewPageDialog.vue'
import PageSettingsDialog from '@/components/pages/PageSettingsDialog.vue'
import PageStatus from '@/components/pages/PageStatus.vue'
import PageSelect from '@/components/pages/PageSelect.vue'
import { cap, homeHeldText, nameIn, onLang, version } from '@/utils/langWords.js'
import { versionNone } from '@/components/pages/langWords.js'
import { homeVersionHeld } from '@/components/pages/pageRules.js'
import { flatWords, hasFlatList, isLeafPage, isRootPage, newPageChoices } from '@/components/pages/pageTemplateRules.js'
import { pageHref, parentIds, treeRows } from '@/components/pages/tree.js'
import SortableTree from '@/components/ui/SortableTree.vue'
import * as T from '@/components/ui/treeOps.js'
import { canPlace, getTemplate, listingSwitch, templateName, templatesFor } from '@/schema/templates.js'
import { schema } from '@/schema/registry.js'
import { toggleNote } from '@/components/collections/labels.js'

const router = useRouter()
const route = useRoute()
const toast = useToast()
const confirm = useConfirm()

const allPages = ref([]) // every page (the rules of «Новая страница» and «Настройки страницы» need the whole tree)
// what the role may see; a role limited to some templates gets a flat list: the parents of its pages are not its pages
const pages = computed(() => allPages.value.filter((p) => can('pages', 'view', { template: p.template })))
const scoped = computed(() => !!app.user && Array.isArray(app.user.templates))
const canNew = computed(() => templatesFor().some((x) => can('pages', 'edit', { template: x.key })))
const noSections = computed(() => schema.sections.length === 0)
const loaded = ref(false)
const loadError = ref('')

// ---- filters and tree state (remembered for this browser tab, so coming back from the editor feels the same)
const SS = 'itk-admin:pages-view'
const saved = (() => { try { return JSON.parse(sessionStorage.getItem(SS) || 'null') } catch (e) { return null } })()
const q = ref(saved?.q || '')
// «Шаблон»: '' = any. A flat list (product, article) opens only from a link with ?template=…, so the plain «Страницы» always starts with the tree
const tpl = ref((typeof route.query.template === 'string' && route.query.template) || (saved?.tpl && !hasFlatList(saved.tpl) ? saved.tpl : ''))
const status = ref(saved?.status || '')
const tr = ref(saved?.tr || '') // «Перевод»: '' | 'missing:<code>' | 'unpub' (multilingual sites only)
const multi = computed(() => isMulti())
const trVal = computed(() => (multi.value && (tr.value === 'unpub' || trOpts.value.some((o) => o[0] === tr.value)) ? tr.value : ''))
const openMap = ref(saved?.open || null) // { [pageId]: boolean }; null = not decided yet (first load opens the first level)
function remember() {
  try { sessionStorage.setItem(SS, JSON.stringify({ q: q.value, tpl: tpl.value, status: status.value, tr: tr.value, open: openMap.value })) } catch (e) { /* not important */ }
}

// the link «Статьи блога» / the old product collection (/pages?template=product): the list opens filtered by that template
watch(() => route.query.template, (v) => { tpl.value = typeof v === 'string' ? v : ''; remember() })
// the filter in the toolbar keeps the address in step, so a reload or the back button brings the same list
function onTpl() { remember(); router.replace({ path: '/pages', query: tpl.value ? { template: tpl.value } : {} }) }

let loadSeq = 0
onBeforeUnmount(() => { loadSeq++ })
async function load() {
  const my = ++loadSeq
  const locale = app.locale
  try {
    const result = await api.pages.list({ locale })
    if (my !== loadSeq || locale !== app.locale) return
    allPages.value = result
    loadError.value = ''
    if (!openMap.value) {
      // first visit: the first level is open, deeper levels are folded
      const roots = new Set(pages.value.filter((p) => !p.parentId).map((p) => p.id))
      openMap.value = Object.fromEntries(parentIds(pages.value).filter((id) => roots.has(id)).map((id) => [id, true]))
    }
  } catch (e) {
    if (my !== loadSeq || locale !== app.locale) return
    loadError.value = e.message || t('pages.load_failed')
  } finally {
    if (my === loadSeq && locale === app.locale) loaded.value = true
  }
}
onMounted(load)

// the templates of the site that have pages (the chosen one always), in the order of the pickers
const tpls = computed(() => templatesFor().filter((x) => x.key === tpl.value || pages.value.some((p) => p.template === x.key)).map((x) => [x.key, x.name]))
// FLAT list of one template (product, article): the template is chosen and has a card
const flatT = computed(() => (tpl.value && hasFlatList(tpl.value) ? getTemplate(tpl.value) : null))
const narrowed = computed(() => !!(q.value.trim() || status.value || trVal.value))
const activeCount = computed(() => [tpl.value && !flatT.value, status.value, tr.value].filter(Boolean).length) // the filters behind «Фильтры» on a phone
const filtering = computed(() => narrowed.value || (!!tpl.value && !flatT.value))
// «Перевод»: one «нет версии» option per non-main language, plus «unpublished work in any version»
const trOpts = computed(() => app.languages.list.filter((l) => !isMain(l.code)).map((l) => [`missing:${l.code}`, cap(t('pages.filter_no_version', { version: versionNone(l.code) }))]))
const isOpen = (id) => !!(openMap.value && openMap.value[id])
// the three filters: an option with the value '' is «all / any» (PageSelect shows its label)
const tplChoices = computed(() => [{ value: '', label: t('pages.filter_all_templates') }, ...tpls.value.map((k) => ({ value: k[0], label: k[1] }))])
const statusChoices = computed(() => [
  { value: '', label: t('pages.filter_any_status') }, { value: 'unpub', label: t('pages.filter_unpublished') },
  { value: 'draft', label: t('pages.filter_drafts_only') }, { value: 'pub', label: t('pages.filter_published') },
])
const trChoices = computed(() => [{ value: '', label: t('pages.filter_any_translation') }, ...trOpts.value.map((o) => ({ value: o[0], label: o[1] })), { value: 'unpub', label: t('pages.filter_edits_any') }])
function setTpl(v) { if (v === tpl.value) return; tpl.value = v; onTpl() }
function setStatus(v) { if (v === status.value) return; status.value = v; remember() }
function setTr(v) { if (v === tr.value) return; tr.value = v; remember() }

const matches = (p) => {
  const needle = q.value.trim().toLowerCase()
  if (needle && !`${p.title} ${p.url}`.toLowerCase().includes(needle)) return false
  if (tpl.value && p.template !== tpl.value) return false
  if (status.value === 'unpub' && !(p.status === 'draft' || p.changed)) return false
  if (status.value === 'draft' && p.status !== 'draft') return false
  if (status.value === 'pub' && (p.status === 'draft' || p.status === 'missing')) return false
  if (trVal.value === 'unpub') return Object.values(p.locales).some((v) => v && (v.status === 'draft' || v.changed))
  if (trVal.value) return !p.locales[trVal.value.slice(8)] // 'missing:<code>'
  return true
}
const ofTemplate = computed(() => (flatT.value ? pages.value.filter((p) => p.template === flatT.value.key) : []))
const byDateDesc = (a, b) => collator.compare(String(b.fields.date || ''), String(a.fields.date || '')) // newest article first, undated last
const flatRows = computed(() => {
  const list = ofTemplate.value.filter(matches)
  return flatT.value && flatT.value.card && flatT.value.card.date ? [...list].sort(byDateDesc) : list
})
const rows = computed(() => (flatT.value
  ? flatRows.value.map((p) => ({ p, lvl: 0, kids: 0 }))
  : filtering.value || scoped.value
    ? pages.value.filter(matches).map((p) => ({ p, lvl: 0, kids: 0 }))
    : treeRows(pages.value, isOpen)))
// from 1400 px two language chips sit on one line (more of them wrap) and the column keeps room for them; narrower windows stack the chips
const stW = computed(() => (multi.value ? { '--lcw': Math.min(app.languages.list.length, 2) * 152 + 28 + 'px' } : undefined))
// the rows of the table carry a direct `key` (the card of a phone takes it as data[dataKey]; a dotted path does not work there)
const tableRows = computed(() => rows.value.map((r) => ({ ...r, key: r.p.id })))
const rowClass = (r) => ['click', { mis: !r.p.translated }]
const folders = computed(() => parentIds(pages.value))
const allOpen = computed(() => folders.value.length > 0 && folders.value.every(isOpen))

function toggle(id) { openMap.value = { ...openMap.value, [id]: !isOpen(id) }; remember() }
function toggleAll() {
  openMap.value = allOpen.value ? {} : Object.fromEntries(folders.value.map((id) => [id, true]))
  remember()
}
function resetFilters() {
  q.value = ''; status.value = ''; tr.value = ''
  if (!flatT.value) tpl.value = '' // a flat list stays on its template: «Все страницы» leaves it
  remember()
  if (!tpl.value && route.query.template) router.replace({ path: '/pages' })
}

// ---- the flat list (product, article): words, columns, thumbs
const words = computed(() => (flatT.value ? flatWords(flatT.value.key) : null))
const flatTitle = computed(() => (flatT.value ? flatT.value.shortcut || flatT.value.name : ''))
const hasDate = computed(() => !!(flatT.value && flatT.value.card && flatT.value.card.date))
// the switch that puts a page of this template into the list of its parent page (schema/templates.js listingSwitch), or null
const listSwitch = computed(() => (flatT.value ? listingSwitch(flatT.value.key) : null))
const parentOf = (p) => (p.parentId ? allPages.value.find((x) => x.id === p.parentId) || null : null)
const thumbOf = (p) => {
  const v = flatT.value && flatT.value.card && flatT.value.card.image && p.fields[flatT.value.card.image]
  return v && v.src ? v : null
}
const dayText = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? formatDate(new Date(+m[1], +m[2] - 1, +m[3]), { day: '2-digit', month: '2-digit', year: 'numeric' }) : '' }
// «Названия и адреса — на английском; у страниц без перевода показано русское название.»: what the titles and addresses of the list are written in
const namesNote = () => (isMain(app.locale)
  ? t('pages.sub_names', { language: onLang(app.locale) })
  : t('pages.sub_names_fallback', { language: onLang(app.locale), name: nameIn(app.languages.main) }))
const flatSub = computed(() => {
  const base = words.value.sub(ofTemplate.value.length, flatT.value.name)
  return multi.value ? `${base} ${namesNote()}` : base
})
// «Добавить статью» is possible while the template has a place (a single template that exists already, or a missing parent page, disables it and says why)
const addChoice = computed(() => (flatT.value ? newPageChoices(mainRows.value, undefined).find((c) => c.template.key === flatT.value.key) : null))
const canAddFlat = computed(() => !!flatT.value && can('pages', 'edit', { template: flatT.value.key }))
const mayEdit = (p) => can('pages', 'edit', { template: p.template })

const subtitle = computed(() => {
  const base = t('pages.sub_count', { count: pages.value.length, domain: app.siteInfo.domain })
  // a page without a version in this language is still listed: it carries the main language's title
  if (multi.value) return `${base} ${namesNote()} ${t('pages.sub_switch_hint')}`
  return `${base} ${t('pages.sub_open_hint')}`
})

const go = (p) => router.push(pageHref(p))
const INTERACTIVE = 'a,button,label,input,select,textarea,[role=switch],.p-toggleswitch,.p-select,.p-menu'
function onRow(p, e) {
  if (e.target.closest(INTERACTIVE)) return
  go(p)
}
const onRowClick = (e) => onRow(e.data.p, e.originalEvent)

// ---- row menu: one ActionMenu for every row (a Menu from 768 px, a sheet from the bottom on a phone)
const rowMenu = ref(null)
const menuOpen = ref(false)
const menuRow = ref(null)
function openMenu(p, e) {
  const same = menuRow.value && menuRow.value.id === p.id
  const at = { currentTarget: e.currentTarget } // the event is gone by the next tick
  menuRow.value = p
  if (menuOpen.value && !same) {
    // the menu is open on another row: close it, then open on this one
    rowMenu.value.hide()
    nextTick(() => rowMenu.value.toggle(at))
    return
  }
  rowMenu.value.toggle(at)
}
const childCount = (p) => allPages.value.filter((x) => x.parentId === p.id).length
const m = computed(() => {
  const p = menuRow.value
  if (!p) return null
  const home = isRootPage(p)
  const leaf = isLeafPage(p) // a product or an article has no child pages
  const kids = childCount(p)
  const lng = multi.value
  const miss = !p.translated // no version in the content language: nothing to publish or unpublish there
  const ver = version(app.locale)
  const held = lng && !isMain(app.locale) && !miss && homeVersionHeld(allPages.value, p, app.locale) // the home page of a language stays while the language has other pages on the site
  const edit = can('pages', 'edit', { template: p.template })
  const pub = can('pages', 'publish', { template: p.template })
  const del = can('pages', 'delete', { template: p.template })
  return {
    miss, edit, del,
    openLabel: miss ? (edit ? cap(t('pages.create_version', { version: ver.acc })) : t('pages.open')) : edit ? t('pages.open') : t('pages.view'),
    publish: pub && !miss && (p.status === 'draft' || p.changed),
    publishLabel: lng ? (p.status === 'draft' ? cap(t('pages.publish_version', { version: ver.acc })) : cap(t('pages.publish_version_changes', { version: ver.gen }))) : (p.status === 'draft' ? t('pages.publish') : t('pages.publish_changes')),
    unpublish: pub && !miss && (!home || (lng && !isMain(app.locale))) && p.status === 'published',
    unpublishLabel: lng ? cap(t('pages.unpublish_version', { version: ver.acc })) : t('pages.unpublish'),
    nest: edit && canNew.value && !home && !leaf,
    removeVersion: del && lng && !isMain(app.locale) && !miss, // delete ONE translation (never the main language)
    removeVersionLabel: cap(t('pages.delete_version', { version: ver.acc })),
    removeVersionOff: held,
    deleteLabel: lng ? t('pages.delete_whole') : t('pages.delete'),
    settingsOff: miss,
    deleteOff: home || kids > 0,
    note: home ? (held ? homeHeldText(app.locale) : isMain(app.locale) ? t('pages.home_locked_note') : '')
      : kids > 0 ? t('pages.delete_has_children', { count: kids })
        : miss ? t('pages.version_missing_note', { version: cap(versionNone(app.locale)) }) : '',
  }
})

const rowItems = computed(() => {
  const x = m.value
  const p = menuRow.value
  if (!x || !p) return []
  const out = [{ label: x.openLabel, icon: x.miss && x.edit ? 'plus' : x.edit ? 'edit' : 'eye', command: () => go(p) }]
  if (x.edit) out.push({ label: t('pages.settings_title'), icon: 'sliders', disabled: x.settingsOff, command: () => openSettings(p) })
  if (x.nest) out.push({ label: t('pages.add_child'), icon: 'plus', command: () => openNew(p.id) })
  if (x.publish || x.unpublish) out.push({ separator: true })
  if (x.publish) out.push({ label: x.publishLabel, icon: 'check', command: () => publishRow(p) })
  if (x.unpublish) out.push({ label: x.unpublishLabel, icon: 'eyeOff', command: () => unpublishRow(p) })
  if (x.del) out.push({ separator: true })
  if (x.removeVersion) out.push({ label: x.removeVersionLabel, icon: 'trash', class: 'itk-danger', disabled: x.removeVersionOff, command: () => removeVersionRow(p) })
  if (x.del) out.push({ label: x.deleteLabel, icon: 'trash', class: 'itk-danger', disabled: x.deleteOff, command: () => removeRow(p) })
  if (x.note) out.push({ label: x.note, disabled: true, class: 'itk-note' })
  return out
})

// ---- dialogs
const newOpen = ref(false)
const newParent = ref(null)
const setOpen = ref(false)
const setPage = ref(null)
const newTemplate = ref('')
function openNew(parentId = null, template = '') { newParent.value = parentId; newTemplate.value = template; newOpen.value = true }
function openSettings(p) {
  if (!p.translated) { toast.error(t('pages.settings_no_version', { version: cap(versionNone(app.locale)) })); return }
  setPage.value = p
  setOpen.value = true
}
// «Новая страница» works with the addresses of the MAIN language, whatever language the list is shown in
const mainRows = computed(() => allPages.value.map((p) => {
  const v = p.locales[app.languages.main]
  return v ? { ...p, title: v.title, url: v.url } : p
}))

async function onCreated(page) {
  toast.show(t('pages.created_toast', { title: page.title }))
  router.push(withLang(`/pages/${page.id}`, app.languages.main))
}
async function onSaved(page) {
  await load()
  toast.show(page.status === 'published' ? t('pages.settings_saved_published') : t('pages.settings_saved'))
}

// ---- publish / unpublish / delete
async function publishRow(p) {
  try {
    await api.pages.publish(p.id, p.locale, p.version)
    toast.show(multi.value ? t('pages.published_version', { version: cap(version(p.locale).nom), title: p.title }) : t('pages.published', { title: p.title }))
    await load()
  } catch (e) {
    if (isConflict(e)) await load()
    toast.error(e.status === 422 ? t('pages.publish_refused', { title: p.title, message: `${e.message.charAt(0).toLowerCase()}${e.message.slice(1)}` }) : e.message, e.status === 422 ? { undoLabel: t('pages.open_lower'), undo: () => go(p) } : {})
  }
}
async function unpublishRow(p) {
  const locale = p.locale
  const ver = version(locale)
  const ok = await confirm({
    title: multi.value ? t('pages.unpublish_version_title', { version: ver.acc, title: p.title }) : t('pages.unpublish_title', { title: p.title }),
    message: multi.value
      ? t('pages.unpublish_version_message', { version: cap(ver.nom), url: p.url })
      : t('pages.unpublish_message'),
    confirmLabel: t('pages.unpublish'),
  })
  if (!ok) return
  try {
    await api.pages.unpublish(p.id, locale)
    await load()
    toast.show(multi.value ? t('pages.unpublished_version', { version: cap(ver.nom), title: p.title }) : t('pages.unpublished', { title: p.title }), { undoLabel: t('pages.undo'), undo: async () => { try { await api.pages.undoUnpublish(p.id, locale); await load() } catch (err) { toast.error(err.message) } } })
  } catch (e) {
    toast.error(e.message)
  }
}
async function removeRow(p) {
  const live = multi.value ? Object.values(p.locales).some((v) => v && v.published) : p.status === 'published'
  const names = multi.value ? app.languages.list.filter((l) => p.locales[l.code]).map((l) => l.name) : []
  // every address that is on the site now (one per published language version): they all stop opening
  const urls = multi.value ? app.languages.list.filter((l) => p.locales[l.code] && p.locales[l.code].published).map((l) => p.locales[l.code].url) : [p.url]
  const hint = m.value && m.value.removeVersion ? ` ${t('pages.delete_hint_one_version', { action: cap(t('pages.delete_version', { version: version(app.locale).acc })) })}` : ''
  const ok = await confirm({
    title: t('pages.delete_title', { title: p.title }),
    message: (live
      ? (urls.length > 1 ? t('pages.delete_live_many', { urls: urls.join(', ') }) : t('pages.delete_live_one', { url: urls[0] || p.url }))
      : t('pages.delete_draft'))
      + (names.length > 1 ? ` ${t('pages.delete_with_versions', { names: names.join(', ') })}${hint}` : ''),
    confirmLabel: t('pages.delete'), danger: true,
  })
  if (!ok) return
  try {
    await api.pages.remove(p.id)
    toast.show(t('pages.deleted', { title: p.title }))
    await load()
  } catch (e) {
    toast.error(e.message)
  }
}
/** Delete ONE translation: the page stays on the site in the other languages. */
async function removeVersionRow(p) {
  const code = app.locale
  const ver = version(code)
  const live = p.status === 'published'
  const ok = await confirm({
    title: t('pages.delete_version_title', { version: ver.acc, title: p.title }),
    message: (live
      ? t('pages.delete_version_live', { language: onLang(code), url: p.url })
      : t('pages.delete_version_draft'))
      + ` ${t('pages.delete_version_tail')}`,
    confirmLabel: cap(t('pages.delete_version', { version: ver.acc })), danger: true,
  })
  if (!ok) return
  try {
    await api.pages.removeTranslation(p.id, code)
    toast.show(t('pages.version_deleted', { version: cap(ver.nom), title: p.title }))
    await load()
  } catch (e) {
    toast.error(e.message)
  }
}

const upd = (p) => fmtPageUpdated(p)

// ---- structure: drag and drop in the tree
const arrange = ref(false)
const arrangeBusy = ref(false)
const canArrange = computed(() => canNew.value && !flatT.value && !filtering.value && !scoped.value && pages.value.length > 1)
const pageTree = computed(() => T.nest(pages.value))
const treeLocked = (p) => (isRootPage(p) ? t('pages.tree_home_locked') : !can('pages', 'edit', { template: p.template }) ? t('pages.tree_forbidden') : false)
function treeRule({ node, parent }) {
  const r = canPlace(node.template, parent, allPages.value, node.id)
  return r.ok ? true : r.reason
}
async function onTreeMove(ev) {
  const before = pageTree.value
  const moved = ev.node
  arrangeBusy.value = true
  try {
    await api.pages.tree(T.payload(ev.nodes, ev.groups))
    await load()
    const parentTitle = ev.to.parentId ? (pages.value.find((x) => x.id === ev.to.parentId) || {}).title || '' : null
    toast.show(ev.to.parentId === ev.from.parentId
      ? t('pages.moved_position', { title: moved.title, position: ev.to.index + 1 })
      : parentTitle === null ? t('pages.moved_top', { title: moved.title }) : t('pages.moved_inside', { title: moved.title, parent: parentTitle }), {
      undoLabel: t('pages.undo'),
      undo: async () => { try { await api.pages.tree(T.payload(before, ev.groups)); await load() } catch (e) { toast.error(e.message) } },
    })
  } catch (e) {
    toast.error(e.message || t('pages.move_failed'))
    await load()
  } finally {
    arrangeBusy.value = false
  }
}

// ---- the list switch of the flat list: a draft change of the page, it goes live on publish
// ToggleSwitch keeps its own value and does not go back when the save fails: the switch shows what is in this map until the list is reloaded, and a failure removes the entry
const optimistic = reactive({})
const listed = (p) => (p.id in optimistic ? optimistic[p.id] : !!p.fields[listSwitch.value.key])
async function toggleListed(p, val) {
  if (val === listed(p)) return // the same value again: nothing changed
  const sw = listSwitch.value
  const { id } = p
  const locale = app.locale
  const set = async (v) => {
    await api.pages.saveDraft(id, locale, { fields: { [sw.key]: v } })
    if (app.locale === locale) await load()
  }
  optimistic[id] = val
  try {
    await set(val)
    toast.show(toggleNote(p.title, sw.label, val), {
      undo: () => set(!val).catch((e) => toast.error(e.message)), undoLabel: t('pages.undo'),
    })
  } catch (e) {
    toast.error(e.message || t('pages.toggle_failed'))
  } finally {
    delete optimistic[id]
  }
}
</script>

<template>
  <div class="page">
    <div class="page-h">
      <div v-if="flatT && loaded && !loadError">
        <Button as="router-link" to="/pages" class="back" variant="link" size="small" :label="t('pages.all_pages')"><template #icon><Icon name="chevL" size="s14" /></template></Button>
        <h1>{{ flatTitle }}</h1>
        <p class="sub page-intro-full">{{ flatSub }}</p>
        <p class="sub page-intro-compact">{{ multi ? namesNote() : words.sub(ofTemplate.length, flatT.name) }}</p>
      </div>
      <div v-else>
        <h1>{{ t('pages.title') }}</h1>
        <p class="sub page-intro-full">{{ loaded && !loadError ? subtitle : t('pages.subtitle_default') }}</p>
        <p class="sub page-intro-compact">{{ loaded && !loadError && multi ? namesNote() : t('pages.subtitle_default') }}</p>
      </div>
      <div class="actions">
        <span v-if="flatT && loaded && canAddFlat" v-tooltip.bottom="tip(addChoice && !addChoice.ok ? addChoice.reason : '')" class="act-w act-main">
          <Button type="button" :disabled="!addChoice || !addChoice.ok" :label="words.add" @click="openNew(null, flatT.key)"><template #icon><Icon name="plus" size="s16" /></template></Button>
        </span>
        <Button v-if="!arrange" as="router-link" :to="flatT ? { path: '/trash', query: { kind: 'page', key: flatT.key } } : '/trash'" severity="secondary" variant="outlined" :label="t('pages.trash')"><template #icon><Icon name="trash" size="s16" /></template></Button>
        <Button v-if="!flatT && canArrange && !arrange" type="button" severity="secondary" variant="outlined" :label="t('pages.arrange')" @click="arrange = true"><template #icon><Icon name="grip" size="s16" /></template></Button>
        <Button v-else-if="arrange" type="button" class="act-main" :label="t('pages.done')" @click="arrange = false"><template #icon><Icon name="check" size="s16" /></template></Button>
        <Button v-if="!flatT && canNew && !arrange" type="button" class="act-main" :label="t('pages.new_page')" @click="openNew()"><template #icon><Icon name="plus" size="s16" /></template></Button>
      </div>
    </div>

    <SchemaEmptyNote v-if="noSections && loaded && !loadError" class="pg-schema-note" />
    <Card v-if="loadError" class="pg-card">
      <template #content>
        <Message severity="error" role="alert"><template #icon><Icon name="alert" size="s16" /></template>{{ loadError }}</Message>
        <Button type="button" class="pg-retry" severity="secondary" variant="outlined" :label="t('pages.retry')" @click="load" />
      </template>
    </Card>
    <Card v-else-if="!loaded" class="pg-card" aria-busy="true"><template #content><div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(8)" :key="r.key" :width="r.width" :height="r.height" /></div></template></Card>

    <Card v-else class="pg-card pg-list">
      <template #content>
        <div v-if="!arrange" class="toolbar">
          <IconField class="pg-search">
            <InputIcon><Icon name="search" size="s16" /></InputIcon>
            <InputText id="pq" v-model="q" type="search" :placeholder="t('pages.search_placeholder')" :aria-label="t('pages.search_label')" autocomplete="off" fluid @input="remember" />
          </IconField>
          <FilterSheet :count="activeCount" @reset="resetFilters">
            <PageSelect id="pk" :model-value="tpl" :options="tplChoices" :aria-label="t('pages.template_label')" :fluid="vp.phone" @update:model-value="setTpl" />
            <PageSelect id="ps" :model-value="status" :options="statusChoices" :aria-label="t('pages.status_label')" :fluid="vp.phone" @update:model-value="setStatus" />
            <PageSelect v-if="multi" id="pt" :model-value="tr" :options="trChoices" :aria-label="t('pages.translation_label')" :fluid="vp.phone" @update:model-value="setTr" />
          </FilterSheet>
          <Button v-if="filtering" type="button" variant="text" size="small" :label="t('pages.reset')" @click="resetFilters"><template #icon><Icon name="x" size="s14" /></template></Button>
          <Button v-else-if="folders.length && !flatT && !scoped" type="button" variant="text" size="small" :label="allOpen ? t('pages.collapse_all') : t('pages.expand_all')" @click="toggleAll" />
          <span v-if="filtering" class="grow" aria-live="polite">{{ t('pages.found', { found: rows.length, total: flatT ? ofTemplate.length : pages.length }) }}</span>
        </div>

        <div v-if="arrange" class="pg-arr">
          <p class="pg-note"><Icon name="info" size="s16" />{{ t('pages.arrange_note') }}</p>
          <SortableTree :nodes="pageTree" :can-drop="treeRule" :locked="treeLocked" :disabled="arrangeBusy" :aria-label="t('pages.tree_label')" @move="onTreeMove" @invalid="toast.error">
            <template #default="{ node }">
              <div class="pg-n">
                <router-link :to="pageHref(node)" class="pg-t">{{ node.title }}</router-link>
                <span class="muted pg-u">{{ node.translated ? node.url : '' }}</span>
                <span class="muted pg-k">{{ templateName(node.template) }}</span>
                <Tag v-if="node.status === 'draft'" severity="secondary" class="tag-draft" :value="t('pages.draft')"><template #icon><span class="dot" aria-hidden="true" /></template></Tag>
              </div>
            </template>
          </SortableTree>
        </div>

        <AdaptiveTable v-else-if="rows.length && flatT" :value="tableRows" data-key="key" :row-class="rowClass" class="pages-t flat-t" @row-click="onRowClick">
          <Column :header="t('pages.col_title')" class="col-main">
            <template #body="{ data: r }">
              <div class="ft">
                <img v-if="thumbOf(r.p)" class="thumb" :src="thumbUrl(thumbOf(r.p).src)" alt="">
                <span v-else class="thumb nophoto"><Icon name="image" size="s16" /></span>
                <router-link v-tooltip.top="tip(r.p.translated ? '' : t('pages.version_missing_title', { version: cap(versionNone(app.locale)) }))" :to="pageHref(r.p)">{{ r.p.title }}</router-link>
              </div>
            </template>
          </Column>
          <Column :header="t('pages.col_url')" class="url">
            <template #body="{ data: r }"><span v-if="r.p.translated" v-tooltip.top="tip(r.p.url)" class="u">{{ r.p.url }}</span><span v-else class="muted">—</span></template>
          </Column>
          <Column :header="t('pages.parent_label')" class="nw">
            <template #body="{ data: r }"><span v-if="parentOf(r.p)">{{ parentOf(r.p).title }}</span><span v-else class="muted">—</span></template>
          </Column>
          <Column v-if="hasDate" :header="t('pages.col_date')" class="nw">
            <template #body="{ data: r }">{{ dayText(r.p.fields.date) || '—' }}</template>
          </Column>
          <Column v-if="listSwitch" :header="listSwitch.label" class="tg">
            <template #body="{ data: r }">
              <span v-tooltip.top="tip(r.p.translated ? '' : t('pages.add_translation_first'))" class="sw-w">
                <ToggleSwitch :model-value="listed(r.p)" :disabled="!r.p.translated || !mayEdit(r.p)" :aria-label="`${listSwitch.label}: ${r.p.title}`" @update:model-value="toggleListed(r.p, $event)" />
              </span>
            </template>
          </Column>
          <Column :header="multi ? t('pages.col_versions') : t('pages.status_label')">
            <template #body="{ data: r }"><PageStatus :page="r.p" :to="pageHref(r.p)" :multi="multi" /></template>
          </Column>
          <Column :header="t('pages.col_changed')" class="muted nw upd">
            <template #body="{ data: r }">{{ r.p.translated ? upd(r.p) : '—' }}</template>
          </Column>
          <Column class="act">
            <template #header><span class="sr">{{ t('pages.col_actions') }}</span></template>
            <template #body="{ data: r }">
              <Button
                type="button" variant="text" severity="secondary" rounded size="small" class="row-more" aria-haspopup="menu" :aria-expanded="menuOpen && !!menuRow && menuRow.id === r.p.id"
                :aria-label="t('pages.row_actions', { title: r.p.title })" @click="openMenu(r.p, $event)"
              ><template #icon><Icon name="more" /></template></Button>
            </template>
          </Column>
          <template #card="{ data: r }">
            <div :class="['pc', { mis: !r.p.translated }]" @click="onRow(r.p, $event)">
              <div class="ft">
                <img v-if="thumbOf(r.p)" class="thumb" :src="thumbUrl(thumbOf(r.p).src)" alt="">
                <span v-else class="thumb nophoto"><Icon name="image" size="s16" /></span>
                <router-link :to="pageHref(r.p)">{{ r.p.title }}</router-link>
              </div>
              <Button
                type="button" variant="text" severity="secondary" rounded size="small" class="row-more pc-more" aria-haspopup="menu" :aria-expanded="menuOpen && !!menuRow && menuRow.id === r.p.id"
                :aria-label="t('pages.row_actions', { title: r.p.title })" @click="openMenu(r.p, $event)"
              ><template #icon><Icon name="more" /></template></Button>
              <div v-if="r.p.translated" class="pc-sub u">{{ r.p.url }}</div>
              <div v-if="parentOf(r.p)" class="pc-sub"><span class="pc-l">{{ t('pages.col_parent') }}: </span>{{ parentOf(r.p).title }}</div>
              <div v-if="hasDate" class="pc-sub"><span class="pc-l">{{ t('pages.col_date') }}: </span>{{ dayText(r.p.fields.date) || '—' }}</div>
              <div v-if="listSwitch" class="pc-sub pc-sw">
                <span class="pc-l">{{ listSwitch.label }}</span>
                <span v-tooltip.top="tip(r.p.translated ? '' : t('pages.add_translation_first'))" class="sw-w">
                  <ToggleSwitch :model-value="listed(r.p)" :disabled="!r.p.translated || !mayEdit(r.p)" :aria-label="`${listSwitch.label}: ${r.p.title}`" @update:model-value="toggleListed(r.p, $event)" />
                </span>
              </div>
              <PageStatus class="pc-st" :page="r.p" :to="pageHref(r.p)" :multi="multi" />
              <div class="pc-sub">{{ r.p.translated ? upd(r.p) : '—' }}</div>
            </div>
          </template>
        </AdaptiveTable>

        <AdaptiveTable v-else-if="rows.length" :value="tableRows" data-key="key" :row-class="rowClass" class="pages-t" @row-click="onRowClick">
          <Column :header="t('pages.col_title')" class="col-main">
            <template #body="{ data: r }">
              <div class="tr-ttl" :style="{ '--l': r.lvl }">
                <Button
                  v-if="r.kids && !filtering && !scoped" type="button" variant="text" severity="secondary" rounded size="small" :class="['twist', { open: isOpen(r.p.id) }]" :aria-expanded="isOpen(r.p.id)"
                  :aria-label="t(isOpen(r.p.id) ? 'pages.collapse_row' : 'pages.expand_row', { title: r.p.title })" @click="toggle(r.p.id)"
                ><template #icon><Icon name="chevR" size="s14" /></template></Button>
                <span v-else class="sp" />
                <router-link v-tooltip.top="tip(r.p.translated ? '' : t('pages.version_missing_title', { version: cap(versionNone(app.locale)) }))" :to="pageHref(r.p)">{{ r.p.title }}</router-link>
                <span v-if="r.kids && !filtering && !scoped" v-tooltip.top="tip(t('pages.children_count', { count: r.kids }))" class="muted kids">{{ r.kids }}</span>
              </div>
            </template>
          </Column>
          <Column :header="t('pages.col_url')" class="url">
            <template #body="{ data: r }"><span v-if="r.p.translated" v-tooltip.top="tip(r.p.url)" class="u">{{ r.p.url }}</span><span v-else class="muted">—</span></template>
          </Column>
          <Column :header="t('pages.template_label')" class="kind nw">
            <template #body="{ data: r }">{{ templateName(r.p.template) }}</template>
          </Column>
          <Column :header="multi ? t('pages.col_versions') : t('pages.status_label')" :class="{ lcs: multi }" :style="stW">
            <template #body="{ data: r }"><PageStatus :page="r.p" :to="pageHref(r.p)" :multi="multi" /></template>
          </Column>
          <Column :header="t('pages.col_changed')" class="muted nw upd">
            <template #body="{ data: r }">{{ r.p.translated ? upd(r.p) : '—' }}</template>
          </Column>
          <Column class="act">
            <template #header><span class="sr">{{ t('pages.col_actions') }}</span></template>
            <template #body="{ data: r }">
              <Button
                type="button" variant="text" severity="secondary" rounded size="small" class="row-more" aria-haspopup="menu" :aria-expanded="menuOpen && !!menuRow && menuRow.id === r.p.id"
                :aria-label="t('pages.row_actions', { title: r.p.title })" @click="openMenu(r.p, $event)"
              ><template #icon><Icon name="more" /></template></Button>
            </template>
          </Column>
          <template #card="{ data: r }">
            <div :class="['pc', 'lvl' + Math.min(r.lvl, 2), { mis: !r.p.translated }]" @click="onRow(r.p, $event)">
              <div class="tr-ttl" :style="{ '--l': r.lvl }">
                <Button
                  v-if="r.kids && !filtering && !scoped" type="button" variant="text" severity="secondary" rounded size="small" :class="['twist', { open: isOpen(r.p.id) }]" :aria-expanded="isOpen(r.p.id)"
                  :aria-label="t(isOpen(r.p.id) ? 'pages.collapse_row' : 'pages.expand_row', { title: r.p.title })" @click="toggle(r.p.id)"
                ><template #icon><Icon name="chevR" size="s14" /></template></Button>
                <span v-else class="sp" />
                <router-link :to="pageHref(r.p)">{{ r.p.title }}</router-link>
                <span v-if="r.kids && !filtering && !scoped" class="muted kids">{{ r.kids }}</span>
              </div>
              <Button
                type="button" variant="text" severity="secondary" rounded size="small" class="row-more pc-more" aria-haspopup="menu" :aria-expanded="menuOpen && !!menuRow && menuRow.id === r.p.id"
                :aria-label="t('pages.row_actions', { title: r.p.title })" @click="openMenu(r.p, $event)"
              ><template #icon><Icon name="more" /></template></Button>
              <div v-if="r.p.translated" class="pc-sub u">{{ r.p.url }}</div>
              <div class="pc-sub">{{ templateName(r.p.template) }}</div>
              <PageStatus class="pc-st" :page="r.p" :to="pageHref(r.p)" :multi="multi" />
              <div class="pc-sub">{{ r.p.translated ? upd(r.p) : '—' }}</div>
            </div>
          </template>
        </AdaptiveTable>

        <EmptyState v-else-if="flatT && !narrowed" icon="pages" :title="words.none" :text="t('pages.flat_empty_text', { template: flatT.name })">
          <Button v-if="canAddFlat" type="button" :disabled="!addChoice || !addChoice.ok" :label="words.add" @click="openNew(null, flatT.key)"><template #icon><Icon name="plus" size="s16" /></template></Button>
        </EmptyState>
        <EmptyState v-else-if="filtering" icon="search" :title="t('pages.nothing_found')" :text="t('pages.nothing_found_text')">
          <Button type="button" severity="secondary" variant="outlined" :label="t('pages.reset_search')" @click="resetFilters" />
        </EmptyState>
        <EmptyState v-else icon="pages" :title="t('pages.empty_title')" :text="canNew ? t('pages.empty_text_can') : t('pages.empty_text_cant')">
          <Button v-if="canNew" type="button" :label="t('pages.new_page')" @click="openNew()"><template #icon><Icon name="plus" size="s16" /></template></Button>
        </EmptyState>
      </template>
    </Card>

    <ActionMenu ref="rowMenu" :model="rowItems" :label="menuRow ? t('pages.row_actions', { title: menuRow.title }) : ''" @show="menuOpen = true" @hide="menuOpen = false" />

    <NewPageDialog v-model:open="newOpen" :pages="mainRows" :parent-id="newParent" :template="newTemplate" @created="onCreated" />
    <PageSettingsDialog v-model:open="setOpen" :page="setPage" :pages="allPages" @saved="onSaved" />
  </div>
</template>

<style scoped>
.page-h { gap: 8px; }
.page-intro-full { display: none; }
.page-intro-compact { display: block; font-size: var(--t-sm); line-height: 1.35; }
.page-h .actions { gap: 8px; }
.page-h .actions .act-main { order: -1; }
@media (min-width: 768px) {
  .page-intro-full { display: block; }
  .page-intro-compact { display: none; }
  .page-h .actions .act-main { order: initial; }
}
.act-w { display: inline-flex; }
.page-h .sub{max-width:74ch}
.pg-schema-note { margin: 0 0 12px; }
/* the card of the screen: the table runs to its edges (the old .sheet had no padding), an error and the placeholder have their own */
.pg-card :deep(.p-card-body) { padding: 18px 22px; gap: 0; }
.pg-card :deep(.p-card-content) { padding: 0; }
.pg-list :deep(.p-card-body) { padding: 0; }
.pg-retry { margin-top: 14px; }
.pg-search { flex: 1 1 220px; max-width: 340px; }
.toolbar .grow { margin-left: auto; color: var(--ink-2); font-size: var(--t-sm); }
.pages-t :deep(th), .pages-t :deep(td) { padding-left: 10px; padding-right: 10px; }
.pages-t :deep(th:first-child), .pages-t :deep(td:first-child) { padding-left: 14px; }
.pages-t :deep(th.act), .pages-t :deep(td.act) { width: 1%; padding-left: 2px; padding-right: 10px; text-align: right; }
.pages-t :deep(tbody tr) { cursor: pointer; }
.pages-t :deep(td.nw), .pages-t :deep(td.upd) { white-space: nowrap; }
.pages-t .u { display: block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pages-t :deep(td.upd) { font-size: var(--t-sm); }
/* two language chips sit on one line from 1400 px and take their room: the name keeps about 260 px so a long product name wraps to two lines, not four */
@media (min-width:1400px){ .pages-t :deep(th.col-main), .pages-t :deep(td.col-main) { min-width: 260px; } .pages-t :deep(th.lcs) { min-width: var(--lcw); } }
.kids{font-size:var(--t-xs);font-variant-numeric:tabular-nums}
.back.p-button { margin: 0 0 6px -2px; padding: 0; min-height: 0; }
/* the flat list of a template: a thumb and the name, the parent page, a date or the list switch */
.flat-t :deep(th.tg), .flat-t :deep(td.tg) { width: 1%; white-space: nowrap; }
.flat-t :deep(.lc-chips) { flex-direction: column; flex-wrap: nowrap; }
.ft{display:flex;align-items:center;gap:12px}
.ft a{font-weight:600;color:var(--ink);text-decoration:none}
.ft a:hover{color:var(--brand-text);text-decoration:underline;text-underline-offset:.2em}
.ft .thumb{width:44px;height:44px;object-fit:contain;background:#fff}
.ft .nophoto{display:grid;place-items:center;color:var(--ink-3);background:var(--hair-2)}
.flat-t :deep(tr.mis) .ft a { color: var(--ink-2); font-weight: 500; }
.pages-t :deep(tr.mis) .tr-ttl a { color: var(--ink-2); font-weight: 500; }
.row-more.p-button { color: var(--ink-2); }
.row-more.p-button:hover, .row-more.p-button[aria-expanded=true] { color: var(--brand-text); background: var(--cy-50); }
.tr-ttl .twist.p-button { width: 28px; min-height: 28px; padding: 0; }
.pg-arr{padding:14px}
.pg-note{display:flex;gap:8px;align-items:flex-start;margin:0 0 12px;max-width:78ch;font-size:var(--t-sm);line-height:1.45;color:var(--ink-2)}
.pg-note .ic{flex:none;margin-top:2px;color:var(--brand-text)}
.pg-n{display:flex;align-items:center;gap:12px;min-width:0}
.pg-t{font-weight:600;color:var(--ink);text-decoration:none;white-space:nowrap}
.pg-t:hover{color:var(--brand-text);text-decoration:underline}
.pg-u{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--t-sm)}
.pg-k{font-size:var(--t-sm);white-space:nowrap;margin-left:auto}
/* phone: the rows are cards; the indent of a child page is smaller, the twist and the menu are finger-sized */
.pc { position: relative; display: flex; flex-direction: column; gap: 3px; padding-right: 44px; min-width: 0; cursor: pointer; }
.pc-more.p-button { position: absolute; top: -6px; right: -8px; }
.pc-sub { font-size: var(--t-sm); color: var(--ink-2); overflow-wrap: anywhere; }
.pc-sub.u { white-space: normal; max-width: none; }
.pc-l { color: var(--ink-3); }
.pc-sw { display: flex; align-items: center; gap: 10px; }
.pc-st { margin-top: 3px; }
.pc .tr-ttl { padding-left: calc(var(--l, 0) * 14px); gap: 2px; }
.pc .tr-ttl .twist.p-button { width: 44px; min-height: 44px; margin: -8px 0 -8px -12px; }
.pc .tr-ttl .sp { width: 32px; }
.pc .tr-ttl a { font-size: var(--t-base); display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
.pc .ft a { display: inline-flex; align-items: center; min-height: 44px; }
.pc.mis .tr-ttl a, .pc.mis .ft a { color: var(--ink-2); font-weight: 500; }
@media (max-width:767px){
  .pg-schema-note { margin: 0 12px 8px; }
  .pg-card :deep(.p-card-body) { padding: 14px 12px; }
  .pg-list :deep(.p-card-body) { padding: 0; }
  .pg-list :deep(.p-dataview-content), .pg-list :deep(.p-dataview) { border: 0; background: none; padding: 0; }
  .pg-search { flex: 1 1 100%; max-width: none; }
  .ft .thumb{width:48px;height:48px}
  .pg-arr{padding:10px}
  .pg-n{flex-wrap:wrap;gap:0 10px}
  .pg-t{white-space:normal}
  .pg-k{margin-left:0}
  .pg-u{flex:1 1 100%}
}
</style>
