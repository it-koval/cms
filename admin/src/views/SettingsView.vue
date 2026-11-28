<script setup>
// Настройки сайта: /settings/:tab? — a left navigation (NAV of components/settings/settingsSchema.js) and the panel of the chosen item:
//   Основное — ALL settings groups of the site schema on one page, one card per group, with a row of links that scroll to a card (/settings/<group> opens it scrolled to that card);
//   Меню (areas + their items), Переадресации, Уведомления (Telegram and the e-mail addresses for requests), Почта (own panel, saved at once), Пользователи и роли (segments; /settings/roles opens «Роли»), Шаблоны (read-only).
// Settings and menus are edited as drafts and saved together from the bottom bar (no publish step; saved = live).
// Redirects are saved at once, row by row; so are the menu AREAS (add / rename / delete, they are structure), while the ITEMS of the areas are drafts. Magenta marks and counters show what is not saved yet.
// Rights: an item the role cannot view is not in the navigation; a settings group it can only view is a read-only card (per card, not per page).
// LANGUAGE: the texts of the site (settings fields flagged `tr`) and the menus belong to the content
// language app.locale (fixed per mount: the route is re-mounted when it changes); every other setting, Telegram and redirects are shared by all languages.
// «SEO» has two segments, the rules of addresses (SeoPanel) and robots.txt / llms.txt (SeoFilesPanel, /settings/seo-files); both save at once, like «Пользователи» and «Роли».
// «Пользователи» and «Роли» (UsersPanel, RolesPanel) save at once and are not part of the save bar. On a site with 2+ languages every item says which of the two it is (LangScope above the panel, captions inside the cards).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { api } from '@/api/index.js'
import { app, can, useLocaleGuard } from '@/stores/app.js'
import { isMulti, pathPrefix } from '@/utils/locales.js'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Toolbar from 'primevue/toolbar'
import Icon from '@/components/ui/Icon.vue'
import PanelError from '@/components/settings/PanelError.vue'
import PanelLoading from '@/components/settings/PanelLoading.vue'
import SettingsFormTab from '@/components/settings/SettingsFormTab.vue'
import MenusEditor from '@/components/settings/MenusEditor.vue'
import TemplatesPanel from '@/components/settings/TemplatesPanel.vue'
import RedirectsPanel from '@/components/settings/RedirectsPanel.vue'
import SeoPanel from '@/components/settings/SeoPanel.vue'
import SeoFilesPanel from '@/components/settings/SeoFilesPanel.vue'
import NotificationsPanel from '@/components/settings/NotificationsPanel.vue'
import UsersPanel from '@/components/settings/UsersPanel.vue'
import ThemePanel from '@/components/settings/ThemePanel.vue'
import McpPanel from '@/components/settings/McpPanel.vue'
import MailPanel from '@/components/settings/MailPanel.vue'
import BotsPanel from '@/components/settings/BotsPanel.vue'
import RolesPanel from '@/components/settings/RolesPanel.vue'
import LangScope from '@/components/settings/LangScope.vue'
import ReadOnlyNote from '@/components/ui/ReadOnlyNote.vue'
import { domId } from '@/components/form/fieldProps.js'
import { onLang } from '@/utils/langWords.js'
import { textsLabel } from '@/components/settings/langText.js'
import { GROUPS, NAV, buildSections, groupOfKey, itemAreas, resolveTab, settingsErrors } from '@/components/settings/settingsSchema.js'
import { getSettingsFields } from '@/schema/settings.js'
import { flattenItems, menuErrorCount } from '@/components/settings/menuModel.js'
import { changedKeys } from '@/utils/fields.js'
import { clone, same } from '@/utils/objects.js'
import { rebaseSettings } from '@/components/settings/rebaseSettings.js'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { t } from '@/i18n/index.js'
import { previewField, resolvePreviewPath } from '@/components/editor/previewTarget.js'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const LOC = app.locale

// the items this role may open, under their headings; an unknown or missing :tab opens the first of them
const navGroups = computed(() => NAV.map((n) => ({ heading: n.heading, items: n.items.filter((i) => itemAreas(i).some((a) => can(a))) })).filter((n) => n.items.length))
const target = computed(() => resolveTab(route.params.tab))
const item = computed(() => {
  const to = target.value
  const open = navGroups.value.flatMap((n) => n.items)
  return (to && open.find((i) => i.key === to.item) ? to.item : (open[0] || {}).key) || 'general'
})
// the segment of «Пользователи и роли» (users | roles) or of «SEO» (rules | files)
const segment = computed(() => (target.value && target.value.item === item.value && target.value.segment) || (item.value === 'seo' ? 'rules' : 'users'))
const SEGMENT_TAB = { users: 'users', roles: 'roles', rules: 'seo', files: 'seo-files' } // segment -> :tab of the route
const itemLabel = computed(() => (navGroups.value.flatMap((n) => n.items).find((i) => i.key === item.value) || {}).label || '')
// Menus, Redirects and Notifications with no «Править»: shown read-only. Users and Roles keep their rows clickable and hide their own buttons; Шаблоны is read-only for everybody;
// the cards of «Основное» are read-only one by one
const areaOf = (key) => (NAV.flatMap((n) => n.items).find((i) => i.key === key) || {}).area
const viewOnly = computed(() => ['menus', 'redirects', 'notifications'].includes(item.value) && !can(areaOf(item.value), 'edit'))
const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const savedSettings = ref(null)
const draftSettings = ref(null)
const savedNotifications = ref(null)
const draftNotifications = ref(null)
const savedMenus = ref(null)
const draftMenus = ref(null)
const menuAreas = ref([])
const forms = ref([])
const settingsForms = ref([])

const READ_ONLY = ['tgFallback', 'tgReady', 'maxFallback', 'mailReady', 'maxReady'] // yes / no answers of the server, never sent back

function normalizeNotifications(s) {
  const o = clone(s)
  o.tgOn ??= true
  o.maxOn ??= true
  for (const key of ['tgRoutes', 'maxRoutes', 'mailRoutes']) {
    // Legacy responses may encode the map as an array when the form key is "0".
    o[key] = o[key] && typeof o[key] === 'object' ? { ...o[key] } : {}
  }
  o.forms ??= true
  return o
}
function normalize(s) {
  const o = clone(s)
  getSettingsFields().forEach((f) => { if (f.t === 'repeater') o[f.k] ??= [] })
  return o
}

async function load() {
  loading.value = true
  try {
    // menus need the right to Меню; a role without it gets none (the server answers 403)
    const menus = can('set:menus')
    const [s, m, f, areas, n] = await Promise.all([api.settings.get(LOC), menus ? api.settings.getMenus(LOC) : {}, api.requests.forms(), menus ? api.settings.getMenuAreas() : [], can('set:notifications') ? api.settings.getNotifications() : {}])
    menuAreas.value = areas
    savedSettings.value = normalize(s)
    draftSettings.value = clone(savedSettings.value)
    savedNotifications.value = normalizeNotifications(n)
    draftNotifications.value = clone(savedNotifications.value)
    savedMenus.value = m
    draftMenus.value = clone(m)
    forms.value = f
    loadError.value = ''
  } catch (e) {
    loadError.value = e.message || t('settings.load_failed')
  } finally {
    loading.value = false
  }
}
onMounted(load)

/* ---- «Основное»: one card per settings group the role may view ---- */
const fieldsOf = (secs) => secs.flatMap((s) => s.fields)
const changedOf = (secs) => new Set(draftSettings.value ? changedKeys(fieldsOf(secs), draftSettings.value, savedSettings.value) : [])
const cards = computed(() => GROUPS.filter((g) => can(g.area)).map((g) => {
  const sections = buildSections(g.key)
  return { ...g, sections, changed: changedOf(sections), editable: can(g.area, 'edit') }
}))

// the errors that stop saving: only of the places the role can edit (a group it only views cannot be fixed by it)
const errors = computed(() => {
  if (!draftSettings.value) return {}
  const site = Object.entries(settingsErrors(draftSettings.value, changedPatch(), 'site')).filter(([k]) => can('set:' + groupOfKey(k), 'edit'))
  const notifications = can('set:notifications', 'edit') ? Object.entries(settingsErrors(draftNotifications.value, notificationPatch(), 'notifications')).map(([k, v]) => ['notification:' + k, v]) : []
  return Object.fromEntries([...site, ...notifications])
})

const counts = computed(() => {
  if (!draftSettings.value) return {}
  const d = draftNotifications.value
  const s = savedNotifications.value
  return {
    notifications: (same(d.tgOn, s.tgOn) ? 0 : 1) + (same(d.forms, s.forms) ? 0 : 1) + (same(d.tgRoutes, s.tgRoutes) ? 0 : 1) + (same(d.maxOn, s.maxOn) ? 0 : 1) + (same(d.maxRoutes, s.maxRoutes) ? 0 : 1) + (same(d.mailRoutes, s.mailRoutes) ? 0 : 1),
    menus: menuAreas.value.filter((a) => !same(draftMenus.value[a.key], savedMenus.value[a.key])).length,
    general: GROUPS.reduce((n, g) => n + changedOf(buildSections(g.key)).size, 0),
  }
})
const total = computed(() => (counts.value.notifications || 0) + (counts.value.menus || 0) + (counts.value.general || 0))

// what the line above the panel tells about languages (sites with 2+ languages only)
const scope = computed(() => {
  if (!isMulti() || ['templates', 'users', 'theme', 'mail', 'bots', 'mcp'].includes(item.value) || (item.value === 'seo' && segment.value === 'files')) return null
  const other = app.languages.list.map((l) => pathPrefix(l.code)).find(Boolean) || '/en'
  switch (item.value) {
    case 'menus': return { mode: 'lang', title: t('settings.scope_menus_title', { lang: onLang(LOC) }), text: t('settings.scope_menus_text') }
    case 'seo': return { mode: 'shared', text: t('settings.scope_seo', { example: `${other}/about-us` }) }
    case 'redirects': return { mode: 'shared', text: t('settings.scope_redirects', { example: `${other}/about-us` }) }
    case 'notifications': return { mode: 'shared', text: t('settings.scope_notifications') }
    default: return cards.value.some((c) => fieldsOf(c.sections).some((f) => f.tr))
      ? { mode: 'lang', title: textsLabel(LOC), text: t('settings.scope_texts') }
      : { mode: 'shared', text: t('settings.scope_shared') }
  }
})
const settingsDirty = computed(() => !!counts.value.general || !!counts.value.notifications)
const menusDirty = computed(() => !!counts.value.menus)

// an area was added / renamed / deleted / made flat (saved at once): the lists of items follow the new list of areas
function onAreas(next, extra = {}) {
  menuAreas.value = next
  const follow = (m) => Object.fromEntries(next.map((a) => [a.key, a.key === extra.flattened ? flattenItems(m[a.key]) : m[a.key] || []]))
  savedMenus.value = follow(savedMenus.value)
  draftMenus.value = follow(draftMenus.value)
}

// only what changed goes to the server: a role that edits one group must not send (and need rights for) the keys of the others
function changedPatch() {
  const d = draftSettings.value
  const s = savedSettings.value
  return Object.fromEntries(Object.keys(d).filter((k) => !READ_ONLY.includes(k) && !same(d[k], s[k])).map((k) => [k, d[k]]))
}

function notificationPatch() {
  return Object.fromEntries(Object.entries(draftNotifications.value).filter(([k, v]) => !READ_ONLY.includes(k) && !same(v, savedNotifications.value[k])))
}
function setNotification(k, v) { draftNotifications.value = { ...draftNotifications.value, [k]: v } }
function setField(k, v) { draftSettings.value = { ...draftSettings.value, [k]: v } }
function revertField(k) {
  setField(k, clone(savedSettings.value[k]))
  toast.show(t('settings.change_reverted'))
}
function onBotsSaved(next) {
  for (const [key, bot] of [['tgReady', 'telegram'], ['maxReady', 'max']]) {
    savedNotifications.value[key] = draftNotifications.value[key] = next[bot].ready
  }
}
function discard() {
  draftSettings.value = clone(savedSettings.value)
  draftMenus.value = clone(savedMenus.value)
  draftNotifications.value = clone(savedNotifications.value)
  toast.show(t('settings.changes_discarded'))
}

/* ---- navigation: items, segments, links to the cards of «Основное» ---- */
const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
async function goItem(key) {
  if (key === item.value && (key !== 'general' || !(target.value && target.value.group))) return
  const failure = await router.push({ name: 'settings', params: { tab: key } })
  if (!failure) window.scrollTo({ top: 0 })
}
// The mobile selector of the section is a Select on a LOCAL model. A pick that does not lead anywhere (a cancelled navigation, a refused «unsaved changes» question) puts the select back on the item that is open:
// Select of PrimeVue writes the picked value into its own copy before it emits and does not undo it when the parent keeps the prop, so the model first takes the pick (a visible change of the prop), and only
// then, after the navigation, the confirmed value (`item`) again.
const selected = ref(item.value)
watch(item, (v) => { selected.value = v })
async function selectItem(key) {
  if (key == null) { selected.value = item.value; return }
  selected.value = key
  await nextTick()
  try { await goItem(key) } finally { selected.value = item.value }
}
// the segments of «Пользователи и роли» and «SEO»: the same way (SelectButton turns a click on the chosen one into `null`)
const segmentValue = ref(segment.value)
watch(segment, (v) => { segmentValue.value = v })
async function goSegment(key) {
  if (key == null || key === segment.value) { segmentValue.value = segment.value; return }
  segmentValue.value = key
  await nextTick()
  try { await router.push({ name: 'settings', params: { tab: SEGMENT_TAB[key] } }) } finally { segmentValue.value = segment.value }
}
const USERS_SEGMENTS = computed(() => [{ value: 'users', label: t('settings.users') }, { value: 'roles', label: t('settings.roles') }])
const SEO_SEGMENTS = computed(() => [{ value: 'rules', label: t('settings.seo_rules') }, { value: 'files', label: t('settings.seo_files') }])
const countOf = (key) => (counts.value[key] ? ` (${counts.value[key]})` : '')

function scrollToGroup(key, behavior = smooth()) {
  activeGroup.value = key
  const card = document.getElementById('card-' + key)
  if (!card) return
  card.scrollIntoView({ block: 'start', behavior })
  const h = document.getElementById('sec-' + key)
  if (h) h.focus({ preventScroll: true })
}
// the card in view: the group link of the nav that is highlighted while the page scrolls (IntersectionObserver on the cards)
const activeGroup = ref('')
let spy = null
const seen = new Set()
function watchCards() {
  if (spy) spy.disconnect()
  spy = null
  seen.clear()
  if (loading.value || item.value !== 'general' || typeof IntersectionObserver === 'undefined') return
  spy = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id)))
    // the last card that has reached the upper 40% of the window, else the first one on screen
    const shown = cards.value.filter((c) => seen.has('card-' + c.key))
    const reached = shown.filter((c) => document.getElementById('card-' + c.key).getBoundingClientRect().top <= window.innerHeight * 0.4)
    const pick = reached[reached.length - 1] || shown[0]
    if (pick) activeGroup.value = pick.key
  }, { rootMargin: '-40px 0px 0px 0px', threshold: Array.from({ length: 21 }, (_, i) => i / 20) })
  cards.value.forEach((c) => { const el = document.getElementById('card-' + c.key); if (el) spy.observe(el) })
}
watch([loading, item, () => cards.value.length], () => nextTick(watchCards), { immediate: true })
onBeforeUnmount(() => { if (spy) spy.disconnect() })

// an old link /settings/<group>: «Основное», scrolled to the card of the group
watch([() => route.params.tab, loading], ([, busy], old) => {
  const to = target.value
  if (busy || !to || !to.group) return
  nextTick(() => scrollToGroup(to.group, old && old[1] === false ? smooth() : 'auto'))
}, { immediate: true })

// the field with an error: «Основное» (or the item the error belongs to), scrolled to, in focus
async function reveal(k) {
  const to = k.startsWith('notification:') ? 'notifications' : 'general'
  k = k.replace(/^notification:/, '')
  if (item.value !== to || (target.value && target.value.group)) await router.push({ name: 'settings', params: { tab: to } })
  await nextTick()
  const prefix = to === 'notifications' ? { tgRoutes: 'tn-', maxRoutes: 'mx-', mailRoutes: 'mn-' }[k] : null
  const el = prefix
    ? document.querySelector(`input[id^="${prefix}"][aria-invalid="true"]`)
    : document.getElementById(domId('set', k))
  const box = el && (el.closest('.field') || el)
  if (!box) return
  box.scrollIntoView({ block: 'center', behavior: smooth() })
  const control = el.matches('input,textarea,select,button,[tabindex],[role=combobox],[role=slider]') ? el : box.querySelector('input,textarea,select,button,[role=combobox],[role=slider],[data-focus-target]')
  if (control) control.focus({ preventScroll: true })
}

watch([loading, () => route.query.field, () => route.query.rows], async ([busy, path, rows]) => {
  const field = previewField(getSettingsFields(), path)
  if (busy || loadError.value || !field || !can('set:' + groupOfKey(field.k), 'view')) return
  const currentPath = resolvePreviewPath(getSettingsFields(), draftSettings.value, path, rows)
  if (!currentPath) { toast.show(t('editor.preview_item_unavailable')); return }
  if (item.value !== 'general') await router.push({ name: 'settings', params: { tab: 'general' }, query: route.query })
  await nextTick()
  for (const form of settingsForms.value) {
    if (await form.focusField(currentPath)) break
  }
})

/* ---- save ---- */
let savePromise = null

function save() {
  if (saving.value || !total.value) return
  const keys = Object.keys(errors.value)
  if (settingsDirty.value && keys.length) {
    reveal(keys.find((k) => (k.startsWith('notification:') ? 'notifications' : 'general') === item.value) || keys[0])
    toast.error(t('settings.save_fix_fields'))
    return
  }
  if (menusDirty.value && menuErrorCount(draftMenus.value)) {
    goItem('menus')
    toast.error(t('settings.save_menu_errors'))
    return
  }
  // Both requests use the data validated by this click. Edits made while either waits stay in the draft.
  const patch = counts.value.general ? clone(changedPatch()) : null
  const notifications = counts.value.notifications ? clone(notificationPatch()) : null
  const sentNotifications = notifications ? clone(draftNotifications.value) : null
  const sentSettings = patch ? clone(draftSettings.value) : null
  const sentMenus = menusDirty.value ? clone(draftMenus.value) : null
  savePromise = persist(patch, sentSettings, notifications, sentNotifications, sentMenus)
}

async function persist(patch, sentSettings, notifications, sentNotifications, sentMenus) {
  saving.value = true
  try {
    if (patch) {
      const res = normalize(await api.settings.update(patch, LOC))
      savedSettings.value = res
      draftSettings.value = rebaseSettings(res, sentSettings, draftSettings.value)
    }
    if (notifications) {
      const res = normalizeNotifications(await api.settings.updateNotifications(notifications))
      savedNotifications.value = res
      draftNotifications.value = rebaseSettings(res, sentNotifications, draftNotifications.value)
    }
    if (sentMenus) {
      const res = await api.settings.saveMenus(sentMenus, LOC)
      savedMenus.value = clone(res)
      if (same(draftMenus.value, sentMenus)) draftMenus.value = clone(res)
    }
    toast.show(t('settings.saved'))
  } catch (e) {
    toast.error(e.message || t('settings.save_failed'))
  } finally {
    saving.value = false
    savePromise = null
  }
}

async function confirmUnsaved(languageSwitch = false) {
  if (savePromise) await savePromise
  if (!total.value) return true
  return confirm({
    title: t(languageSwitch ? 'settings.switch_title' : 'settings.leave_title'),
    message: t(languageSwitch ? 'settings.switch_message' : 'settings.leave_message', { total: total.value }),
    confirmLabel: t(languageSwitch ? 'settings.switch_confirm' : 'settings.leave_confirm'), cancelLabel: t('settings.stay'), danger: true,
  })
}

onBeforeRouteLeave((to) => to.name === 'settings' || confirmUnsaved())

const unsavedBar = t('settings.unsaved_bar').split('{total}') // the number stands in bold between the halves of the sentence

useLocaleGuard(() => confirmUnsaved(true))
</script>
<template>
  <div class="page">
    <div class="page-h">
      <div>
        <h1>{{ t('settings.title') }}</h1>
        <p class="sub">{{ t('settings.subtitle') }}</p>
      </div>
    </div>

    <div class="set-wrap">
      <div class="settings">
        <nav class="snav" :aria-label="t('settings.nav_label')">
          <div v-for="n in navGroups" :key="n.heading" class="snav-g" role="group" :aria-label="n.heading">
            <div class="snav-h" aria-hidden="true">{{ n.heading }}</div>
            <template v-for="i in n.items" :key="i.key">
              <router-link v-slot="{ href }" :to="{ name: 'settings', params: { tab: i.key } }" custom>
                <a :href="href" :aria-current="item === i.key ? 'page' : undefined" @click.prevent="goItem(i.key)">
                  <span>{{ i.label }}</span>
                  <Badge v-if="counts[i.key]" severity="secondary" :value="String(counts[i.key])" :aria-label="t('settings.unsaved_count', { n: counts[i.key] })" />
                </a>
              </router-link>
              <div v-if="i.key === 'general' && item === 'general' && !loading && cards.length > 1" class="snav-sub" role="group" :aria-label="t('settings.groups_label')">
                <Button
                  v-for="c in cards" :key="c.key" class="sn-b" type="button" variant="text" size="small" severity="secondary" :aria-current="activeGroup === c.key ? 'true' : undefined" :label="c.title"
                  :badge="c.changed.size ? String(c.changed.size) : undefined" badge-severity="secondary" :aria-label="c.changed.size ? `${c.title}. ${t('settings.unsaved_count', { n: c.changed.size })}` : undefined" @click="scrollToGroup(c.key)"
                />
              </div>
            </template>
          </div>
        </nav>
        <div class="set-sel">
          <label id="set-sel_l" class="sr" for="set-sel">{{ t('settings.section_label') }}</label>
          <Select
            label-id="set-sel" aria-labelledby="set-sel_l" :model-value="selected" :options="navGroups" option-group-label="heading" option-group-children="items" option-label="label" option-value="key"
            append-to="body" scroll-height="60vh" fluid @update:model-value="selectItem"
          >
            <template #option="{ option }">{{ option.label }}{{ countOf(option.key) }}</template>
          </Select>
        </div>

        <section class="set-panel" :aria-label="itemLabel">
          <PanelLoading v-if="loading" :rows="7" />
          <PanelError v-else-if="loadError" class="set-load" :text="loadError" @retry="load" />
          <template v-else>
            <LangScope v-if="scope" :mode="scope.mode" :title="scope.title" :text="scope.text" />
            <template v-if="item === 'general'">
              <h2 class="sr">{{ t('settings.nav_general') }}</h2>
              <nav v-if="cards.length > 1" class="set-jump" :aria-label="t('settings.groups_label')">
                <Button
                  v-for="c in cards" :key="c.key" class="sj-b" type="button" size="small" variant="outlined" severity="secondary" rounded :label="c.title"
                  :badge="c.changed.size ? String(c.changed.size) : undefined" badge-severity="secondary" :aria-label="c.changed.size ? `${c.title}. ${t('settings.unsaved_count', { n: c.changed.size })}` : undefined" @click="scrollToGroup(c.key)"
                />
              </nav>
              <SettingsFormTab
                v-for="c in cards" :key="c.key" ref="settingsForms" :sections="c.sections" :data="draftSettings" :changed="c.changed" :errors="errors" :marks="isMulti()" :locale="LOC"
                :readonly="!c.editable" @set="setField" @revert="revertField"
              />
              <Card v-if="!cards.length" class="st-card set-load"><template #content>{{ t('settings.none_available') }}</template></Card>
            </template>
            <template v-else-if="item === 'users'">
              <SelectButton
                class="set-seg" :model-value="segmentValue" :options="USERS_SEGMENTS" option-label="label" option-value="value" :allow-empty="false" :aria-label="t('settings.segment_label')"
                @update:model-value="goSegment"
              />
              <UsersPanel v-if="segment === 'users'" />
              <RolesPanel v-else />
            </template>
            <template v-else-if="item === 'seo'">
              <SelectButton
                class="set-seg" :model-value="segmentValue" :options="SEO_SEGMENTS" option-label="label" option-value="value" :allow-empty="false" :aria-label="t('settings.segment_label')"
                @update:model-value="goSegment"
              />
              <SeoPanel v-if="segment === 'rules'" />
              <SeoFilesPanel v-else />
            </template>
            <template v-else>
              <h2 v-if="item === 'templates'" class="sr">{{ t('settings.nav_templates') }}</h2>
              <ReadOnlyNote v-if="viewOnly" :text="t('settings.view_only')" />
              <div :class="{ 'ro-zone': viewOnly }" :inert="viewOnly || undefined">
                <MenusEditor v-if="item === 'menus'" v-model="draftMenus" :saved="savedMenus" :areas="menuAreas" @areas="onAreas" />
                <TemplatesPanel v-else-if="item === 'templates'" />
                <ThemePanel v-else-if="item === 'theme'" />
                <MailPanel v-else-if="item === 'mail'" />
                <BotsPanel v-else-if="item === 'bots'" @saved="onBotsSaved" />
                <McpPanel v-else-if="item === 'mcp'" />
                <RedirectsPanel v-else-if="item === 'redirects'" />
                <NotificationsPanel v-else-if="item === 'notifications'" :data="draftNotifications" :saved="savedNotifications" :forms="forms" @set="setNotification" />
              </div>
            </template>
          </template>
        </section>
      </div>
    </div>

    <Toolbar v-if="total" class="savebar set-bar" role="region" :aria-label="t('settings.unsaved_region')">
      <template #start>
        <span class="pmark" aria-hidden="true"><i /></span>
        <span class="set-bar-t">{{ unsavedBar[0] }}<b class="num">{{ total }}</b>{{ unsavedBar[1] }}</span>
      </template>
      <template #end>
        <Button type="button" class="sb-b" data-action="discard" variant="outlined" severity="secondary" :disabled="saving" :label="t('settings.discard_all')" @click="discard" />
        <Button type="button" class="sb-b sb-main" data-action="save" :loading="saving" :label="t('settings.save')" @click="save">
          <template #icon="slot"><Icon :class="slot.class" name="save" size="s16" /></template>
        </Button>
      </template>
    </Toolbar>
  </div>
</template>

<style scoped>
.set-panel{min-width:0;max-width:900px}
.set-load{margin-bottom:16px}
.set-seg{margin-bottom:14px}
/* a narrow panel (the rail takes 236px of the window): the navigation of the left column becomes this select above the panel (the container is .set-wrap, views.css) */
.set-sel{display:none;margin-bottom:14px}
@container (max-width: 760px){.set-sel{display:block}}
@media (min-width:1200px){
  .set-bar{left:calc(var(--rail-w) + (100vw - var(--rail-w)) / 2);bottom:78px} /* above the toasts, which sit at the bottom edge */
}
</style>
