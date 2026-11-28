<script setup>
// Top bar of the page editor: ← Страницы, page name with a dropdown of pages, status chip, undo / redo, save state,
// Компьютер / Телефон, «Структура», Предпросмотр, «Опубликовать» with the change count.
// Multilingual sites: a language select with status dots next to the page name (PageLangSelect), «Удалить <язык> версию» in the page menu (never for the main language),
// and the publish button acts on the language on screen. A page without a version in that language shows only the left part (back, name, language select).
// RIGHTS: without «Править» there is no undo / save state / publish (the page is only looked at); without «Публиковать» the main button says «Отправить на публикацию» (and «Ждёт публикации» once sent);
// a version that waits gets an amber chip, and the person who may publish it gets «Вернуть автору» next to «Опубликовать».
// A phone: «Настройки страницы» is an icon on the second row (one touch), next to undo / redo and «⋯».
// Plugins of the site add buttons here (window.ITK.registerPlugin({ editorActions }), plugins/state.js): after «Предпросмотр», in «⋯» on a phone; the autosave is flushed before one runs.
import { computed, inject, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import ButtonGroup from 'primevue/buttongroup'
import SelectButton from 'primevue/selectbutton'
import ToggleButton from 'primevue/togglebutton'
import Tag from 'primevue/tag'
import Toolbar from 'primevue/toolbar'
import Icon from '@/components/ui/Icon.vue'
import ActionMenu from '@/components/ui/ActionMenu.vue'
import StatusChip from '@/components/ui/StatusChip.vue'
import { tip } from '@/primevue/tip.js'
import PublishPopover from './PublishPopover.vue'
import PageLangSelect from './PageLangSelect.vue'
import HistoryDrawer from '@/components/history/HistoryDrawer.vue'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { toast } from '@/components/ui/useToast.js'
import { http } from '@/api/http.js'
import { pluginEditorActions } from '@/plugins/state.js'
import { app, can } from '@/stores/app.js'
import { isMain, isMulti } from '@/utils/locales.js'
import { versionNone } from '@/components/pages/langWords.js'
import { cap, homeHeldText, onLang, version } from '@/utils/langWords.js'
import { homeVersionHeld } from '@/components/pages/pageRules.js'
import { getTemplate } from '@/schema/templates.js'
import { clone } from '@/utils/objects.js'
import { t } from '@/i18n/index.js'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'
import { vp } from '@/utils/viewport.js'

const ed = inject(EDITOR_KEY)
const ui = inject(EDITOR_UI_KEY)
const router = useRouter()
const confirm = useConfirm()

const pageMenu = ref(null)
const pgOpen = ref(false)
const moreMenu = ref(null)
const moreOpen = ref(false)
const pubPop = ref(null)
const pubOpen = ref(false)
const histOpen = ref(false)

const multi = computed(() => isMulti())
const ver = computed(() => version(ed.locale))
const n = computed(() => ed.changes.length)
const canRemoveVersion = computed(() => multi.value && !isMain(ed.locale) && !!ed.page && ed.canDelete)
const submitMode = computed(() => !ed.canPublish) // «Отправить на публикацию» instead of «Опубликовать»
// Removing a home translation is blocked while that language has other pages on the site.
const held = computed(() => canRemoveVersion.value && homeVersionHeld(ed.pages, ed.shell, ed.locale))
// an article or a product goes back to its flat list («Статьи блога», «Товары»), any other page to «Страницы»
const backTo = computed(() => { const t = ed.template; return t && t.shortcut && getTemplate(t.key) ? { path: '/pages', query: { template: t.key } } : '/pages' })
const backLabel = computed(() => (ed.template && ed.template.shortcut) || t('editor.back_pages'))
const saveText = computed(() => (ed.save === 'busy' ? t('editor.save_busy') : ed.save === 'error' ? t('editor.save_error') : t('editor.save_done')))

/* a PHONE: two rows (two Toolbars). Row 1: back, name with its state, language, publish. Row 2: «Форма | Предпросмотр» (icons), undo / redo, settings, «⋯» (44 px each). Everything else is in «⋯» */
const STATE = { published: t('editor.state_published'), draft: t('editor.state_draft'), changed: t('editor.state_changed') }
const stateText = computed(() => (ed.awaiting ? t('editor.state_awaiting') : STATE[ed.status] || ''))
const subText = computed(() => (ed.readOnly ? t('editor.view_only') : ed.save === 'saved' ? stateText.value || saveText.value : saveText.value))
// the state of the page on a phone is a colored dot before the name (the word «Опубликована» took the width the name needs); the save state wins while it is busy or failed
const dotState = computed(() => (ed.save === 'busy' || ed.save === 'error' ? ed.save : ed.awaiting ? 'awaiting' : ed.status || 'draft'))
// a multilingual site shows the state of the current version in the language select next to the name (its .ls-dot): the second dot would say the same in other colors. Only a save in progress or failed (the language select does not know it) still gets the dot.
const showDot = computed(() => !isMulti() || ed.save === 'busy' || ed.save === 'error')
const pubText = computed(() => (!submitMode.value ? t('editor.publish') : ed.awaiting ? t('editor.pub_waits') : t('editor.pub_send_short')))

/* the page list as a tree: parents first, children indented */
const rows = computed(() => {
  const out = []
  const list = ed.pages.filter((p) => can('pages', 'view', { template: p.template })) // only pages the role may open
  const walk = (parent, lvl) => list.filter((p) => (p.parentId || null) === parent).forEach((p) => { out.push([p, lvl]); walk(p.id, lvl + 1) })
  walk(null, 0)
  list.filter((p) => !out.some(([x]) => x.id === p.id)).forEach((p) => out.push([p, 0])) // orphans
  return out
})
function go(p) {
  if (p.id === ed.pageId) return
  router.push(`/pages/${p.id}`)
}
async function removeVersion() {
  const live = !!ed.published
  const title = ed.page.title
  const ok = await confirm({
    title: t('editor.remove_title', { ver: ver.value.acc, title }),
    message: live ? t('editor.remove_msg_live', { lang: onLang(ed.locale), url: ed.page.url }) : t('editor.remove_msg_draft'),
    confirmLabel: t('editor.remove_version', { ver: ver.value.acc }), danger: true,
  })
  if (!ok) return
  if (await ed.removeVersion()) toast.show(t('editor.removed_toast', { ver: cap(ver.value.nom), title, main: cap(version(app.languages.main).nom) }))
}
function settings() {
  ui.openSettings()
}
function openPublish(event) {
  if (!n.value || (submitMode.value && ed.awaiting)) return
  pubPop.value?.toggle(event)
}
/* buttons of the plugins of the site */
// `page` is a copy of the draft taken when it is read (not on every keystroke): a plugin cannot change the editor's own object through it
const pluginCtx = (trigger = null) => ({
  pageId: ed.pageId, locale: ed.locale, title: ed.pageTitle, status: ed.status, template: ed.tplKey, readOnly: ed.readOnly,
  get page() { return clone(ed.page) },
  flush: () => ed.flushAll(), reload: () => ed.reloadDraft(), toast, http, trigger,
})
const pluginButtons = computed(() => {
  if (!ed.page) return []
  const ctx = pluginCtx()
  return pluginEditorActions().filter((a) => {
    if (!a.when) return true
    try { return !!a.when(ctx) } catch (e) { console.error(`[ITK] ${t('editor.plugin_when_failed', { name: a.name })}`, e); return false }
  })
})
let moreTrigger = null // The phone menu item is gone when the plugin runs; keep the button that opened it.
function openMore(event) {
  moreTrigger = event.currentTarget
  moreMenu.value.toggle(event)
}
async function runPlugin(a, trigger = null) {
  try {
    await ed.flushAll() // The trigger was captured before waiting, while event.currentTarget was still available.
    await a.run(pluginCtx(trigger))
  } catch (e) {
    toast.error((e && e.message) || t('editor.plugin_failed', { label: a.label }))
  }
}

/** «История»: the last autosave goes to the server first, so the newest entry is the page as it is on screen. */
async function openHistory() {
  try {
    await ed.flushAll()
  } catch (e) {
    toast.error((e && e.message) || t('editor.err_save_page'))
    return
  }
  histOpen.value = true
}
/** A version came back from the history: the editor takes the new draft. */
async function onRestored() {
  try {
    await ed.reloadDraft()
  } catch (e) {
    toast.error((e && e.message) || t('editor.err_refresh_page'))
  } finally {
    histOpen.value = false
  }
}
async function giveBack() {
  const ok = await confirm({
    title: t('editor.return_title'),
    message: t('editor.return_msg', { title: ed.pageTitle }),
    confirmLabel: t('editor.return_to_author'), cancelLabel: t('editor.pub_not_now'),
  })
  if (ok) await ed.returnToAuthor()
}

const DEVICES = computed(() => [
  { value: 'desktop', label: t('editor.device_desktop'), icon: 'monitor' },
  { value: 'phone', label: t('editor.device_phone'), icon: 'phone2' },
])
const PANES = computed(() => [
  { value: 'form', label: t('editor.pane_form'), icon: 'sliders' },
  { value: 'preview', label: t('editor.preview'), icon: 'eye' },
])
// SelectButton with allowEmpty off never gives null, but a pick of the picked one again must not send anything
const pickDevice = (v) => { if (v && v !== ed.device) ui.setDevice(v) }
const pickPane = (v) => { if (v && v !== ed.pane) ui.setPane(v) }
const giveBackShown = computed(() => !ed.readOnly && ed.canPublish && !!ed.awaiting)
const pubTip = computed(() => (submitMode.value ? (ed.awaiting ? t('editor.sent_already') : '') : multi.value ? t('editor.pub_all_multi', { ver: ver.value.acc }) : ''))
const pubLabel = computed(() => (!submitMode.value ? t('editor.publish') : ed.awaiting ? t('editor.state_awaiting') : t('editor.submit')))
const pubBadge = computed(() => (n.value && !(submitMode.value && ed.awaiting) ? String(n.value) : undefined))

/* the menus: the page list and the settings (the name of the page), «⋯» of a phone. ActionMenu: a Menu from 768 px, a sheet from the bottom on a phone */
const pageItems = computed(() => {
  const out = []
  if (ed.page) {
    if (!ed.readOnly) out.push({ label: t('editor.settings_title'), icon: 'sliders', command: settings })
    if (canRemoveVersion.value) {
      if (!ed.readOnly) out.push({ separator: true })
      out.push({ label: t('editor.remove_version', { ver: ver.value.acc }), icon: 'trash', class: 'itk-danger', disabled: held.value, command: removeVersion })
      if (held.value) out.push({ label: homeHeldText(ed.locale), disabled: true, class: 'itk-note' })
    }
    if (!ed.readOnly || canRemoveVersion.value) out.push({ separator: true })
  }
  rows.value.forEach(([p, l]) => out.push({
    label: p.title + (multi.value && !p.translated ? ` · ${t('editor.no_translation_sub')}` : ''), class: ['itk-pg-row', { 'itk-cur': p.id === ed.pageId }], style: { '--lvl': l }, command: () => go(p),
  }))
  return out
})
const moreItems = computed(() => {
  const out = [
    { label: t('editor.sb_outline'), icon: 'layers', command: () => ui.goSb('outline', { focus: 'head' }) },
    { label: t('editor.history'), icon: 'clock', command: openHistory },
  ]
  if (!ed.readOnly) out.push({ label: t('editor.settings_title'), icon: 'sliders', command: () => ui.openSettings() })
  out.push({ label: t('editor.preview_full'), icon: 'monitor', command: () => ui.openPreview() })
  pluginButtons.value.forEach((a) => out.push({ label: a.label, icon: a.icon, command: () => runPlugin(a, moreTrigger) }))
  if (giveBackShown.value) out.push({ label: t('editor.return_to_author'), icon: 'undo', command: giveBack })
  if (canRemoveVersion.value) {
    out.push({ separator: true })
    out.push({ label: t('editor.remove_version', { ver: ver.value.acc }), icon: 'trash', class: 'itk-danger', disabled: held.value, command: removeVersion })
  }
  return out
})
const pageMenuLabel = computed(() => t(ed.page ? 'editor.page_menu_label' : 'editor.page_menu_pick', { title: ed.pageTitle }))
const TB_PT = { start: { class: 'ed-l' }, center: { class: 'ed-c' }, end: { class: 'ed-r' } }
const SUB_PT = { start: { class: 'ed-pane' }, end: { class: 'ed-sub-r' } }
// «Форма | Предпросмотр» of a phone: icons only, so the second row keeps 44 px buttons on 320 px. The label is cut out visually by .sr (not display:none): each toggle takes its
// name from that text (SPEC 13 А9: SelectButton 4.5.5 cannot give one option an aria-label, ToggleButton writes its own over pt), and a tooltip shows it on a hover
const PANE_PT = { root: { 'aria-label': t('editor.pane_label') } }
</script>

<template>
  <header id="edTop" :class="['ed-top', { multi }]">
    <!-- a desktop and a tablet: ONE Toolbar. start: back, the name of the page, language, state. center: undo and redo, save state, the view. end: the actions -->
    <Toolbar v-if="!vp.phone" class="ed-row" :aria-label="t('editor.topbar_label')" :pt="TB_PT">
      <template #start>
        <Button as="router-link" :to="backTo" class="tb-back" variant="text" severity="secondary" :label="backLabel" :aria-label="t('editor.back_to', { label: backLabel })"><template #icon><Icon name="chevL" size="s16" /></template></Button>
        <Button
          class="pg-sw" type="button" variant="text" severity="secondary" aria-haspopup="menu" :aria-expanded="pgOpen" :aria-label="pageMenuLabel" @click="pageMenu.toggle($event)"
        ><span class="pg-t"><b>{{ ed.pageTitle }}</b></span><Icon name="chevD" size="s14" /></Button>
        <PageLangSelect />
        <template v-if="ed.page">
          <StatusChip :status="ed.status" />
          <StatusChip v-if="ed.awaiting" v-tooltip.bottom="tip(t('editor.sent_by', { by: ed.awaiting.by }))" status="warn" :label="t('editor.state_awaiting')" />
        </template>
        <Tag v-else v-tooltip.bottom="tip(cap(t('editor.chip_no_version', { ver: versionNone(ed.locale) })))" severity="secondary" :value="t('editor.no_translation')" />
      </template>
      <template v-if="ed.page" #center>
        <ButtonGroup v-if="!ed.readOnly" role="group" :aria-label="t('editor.history')">
          <Button id="undoBtn" v-tooltip.bottom="tip(t('editor.undo_hint'))" type="button" variant="text" severity="secondary" :aria-label="t('editor.undo')" :disabled="!ed.canUndo" @click="ui.step(-1)"><template #icon><Icon name="undo" /></template></Button>
          <Button id="redoBtn" v-tooltip.bottom="tip(t('editor.redo_hint'))" type="button" variant="text" severity="secondary" :aria-label="t('editor.redo')" :disabled="!ed.canRedo" @click="ui.step(1)"><template #icon><Icon name="redo" /></template></Button>
        </ButtonGroup>
        <span v-if="!ed.readOnly" class="save-st" :data-s="ed.save === 'saved' ? '' : ed.save" role="status">{{ saveText }}</span>
        <SelectButton
          class="dev-sw" :model-value="ed.device" :options="DEVICES" option-value="value" option-label="label" :allow-empty="false" size="small" :pt="{ root: { 'aria-label': t('editor.view_mode') } }" @update:model-value="pickDevice"
        ><template #option="{ option }"><Icon :name="option.icon" size="s16" /><span class="dev-t">{{ option.label }}</span></template></SelectButton>
      </template>
      <template v-if="ed.page" #end>
        <ToggleButton
          id="sbBtn" v-tooltip.bottom="tip(t('editor.sb_outline'))" class="ed-sec" size="small" :model-value="ed.sb === 'outline'" :on-label="t('editor.outline_title')" :off-label="t('editor.outline_title')" aria-controls="sb"
          :aria-label="t('editor.sb_outline')" @update:model-value="ui.toggleSb()"
        ><template #icon><Icon name="layers" size="s16" /></template></ToggleButton>
        <Button v-tooltip.bottom="tip(t('editor.history'))" type="button" class="ed-sec" severity="secondary" variant="outlined" :label="t('editor.history_btn')" :aria-label="t('editor.history')" @click="openHistory"><template #icon><Icon name="clock" size="s16" /></template></Button>
        <Button v-tooltip.bottom="tip(t('editor.preview'))" type="button" class="ed-sec" severity="secondary" variant="outlined" :label="t('editor.preview')" :aria-label="t('editor.preview')" @click="ui.openPreview()"><template #icon><Icon name="eye" size="s16" /></template></Button>
        <Button v-if="!ed.readOnly" id="settingsBtn" v-tooltip.bottom="tip(t('editor.settings_title'))" type="button" class="ed-ico" severity="secondary" variant="outlined" :aria-label="t('editor.settings_title')" @click="ui.openSettings()"><template #icon><Icon name="sliders" size="s16" /></template></Button>
        <Button
          v-for="a in pluginButtons" :key="a.name" v-tooltip.bottom="tip(a.title || a.label)" type="button" class="ed-sec" severity="secondary" variant="outlined" :label="a.label" :aria-label="a.label" @click="runPlugin(a, $event.currentTarget)"
        ><template #icon><Icon :name="a.icon" size="s16" /></template></Button>
        <Button v-if="giveBackShown" type="button" severity="secondary" variant="outlined" :label="t('editor.return_to_author')" @click="giveBack" />
        <span v-if="!ed.readOnly" v-tooltip.bottom="tip(pubTip)" class="ed-pubw">
          <Button
            id="pubBtn" type="button" :label="pubLabel" :badge="pubBadge" badge-severity="contrast" aria-haspopup="dialog" :aria-expanded="pubOpen" :disabled="!n || (submitMode && !!ed.awaiting)" @click="openPublish($event)"
          />
        </span>
      </template>
    </Toolbar>

    <!-- a phone: two rows. Row 1: back, name with its state, language, publish. Row 2: «Форма | Предпросмотр», undo / redo, «⋯» -->
    <template v-else>
      <Toolbar class="ed-row" :aria-label="t('editor.topbar_label')" :pt="TB_PT">
        <template #start>
          <Button as="router-link" :to="backTo" class="tb-back" variant="text" severity="secondary" :aria-label="t('editor.back_to', { label: backLabel })"><template #icon><Icon name="chevL" size="s16" /></template></Button>
          <Button
            class="pg-sw" type="button" variant="text" severity="secondary" aria-haspopup="menu" :aria-expanded="pgOpen" :aria-label="ed.page && subText ? `${pageMenuLabel}. ${subText}` : pageMenuLabel" @click="pageMenu.toggle($event)"
          ><span class="pg-t"><i v-if="ed.page && showDot" v-tooltip.bottom="tip(subText)" role="img" :aria-label="subText" :data-state="dotState" class="st-dot" /><b>{{ ed.pageTitle }}</b></span><Icon name="chevD" size="s14" /></Button>
          <PageLangSelect />
          <Tag v-if="!ed.page" severity="secondary" :value="t('editor.no_translation')" />
        </template>
        <template v-if="ed.page && !ed.readOnly" #end>
          <Button
            id="pubBtn" type="button" :label="pubText" :badge="pubBadge" badge-severity="contrast" badge-class="pub-cnt" aria-haspopup="dialog" :aria-expanded="pubOpen" :disabled="!n || (submitMode && !!ed.awaiting)"
            :aria-label="pubLabel" @click="openPublish($event)"
          />
        </template>
      </Toolbar>
      <Toolbar v-if="ed.page" class="ed-row ed-sub" :aria-label="t('editor.pane_label')" :pt="SUB_PT">
        <template #start>
          <SelectButton :model-value="ed.pane" :options="PANES" option-value="value" option-label="label" :allow-empty="false" :pt="PANE_PT" @update:model-value="pickPane">
            <template #option="{ option }"><span v-tooltip.bottom="tip(option.label)" class="ed-pane-o"><Icon :name="option.icon" size="s16" /><span :class="['ed-pane-tx', { sr: vp.phone }]">{{ option.label }}</span></span></template>
          </SelectButton>
        </template>
        <template #end>
          <ButtonGroup v-if="!ed.readOnly" role="group" :aria-label="t('editor.history')">
            <Button type="button" class="ed-ib" variant="text" severity="secondary" :aria-label="t('editor.undo')" :disabled="!ed.canUndo" @click="ui.step(-1)"><template #icon><Icon name="undo" /></template></Button>
            <Button type="button" class="ed-ib" variant="text" severity="secondary" :aria-label="t('editor.redo')" :disabled="!ed.canRedo" @click="ui.step(1)"><template #icon><Icon name="redo" /></template></Button>
          </ButtonGroup>
          <Button v-if="!ed.readOnly" id="settingsBtn" type="button" class="ed-ib" variant="text" severity="secondary" :aria-label="t('editor.settings_title')" @click="ui.openSettings()"><template #icon><Icon name="sliders" size="s16" /></template></Button>
          <Button type="button" class="ed-ib" variant="text" severity="secondary" aria-haspopup="menu" :aria-expanded="moreOpen" :aria-label="t('editor.more_label')" @click="openMore($event)"><template #icon><Icon name="more" size="s20" /></template></Button>
        </template>
      </Toolbar>
    </template>

    <ActionMenu ref="pageMenu" :model="pageItems" :label="pageMenuLabel" class="itk-pg-menu" @show="pgOpen = true" @hide="pgOpen = false" />
    <ActionMenu v-if="vp.phone && ed.page" ref="moreMenu" :model="moreItems" :label="t('editor.more')" @show="moreOpen = true" @hide="moreOpen = false" />
    <PublishPopover v-if="ed.page && !ed.readOnly" ref="pubPop" @update:open="pubOpen = $event" />
    <HistoryDrawer v-if="ed.page" v-model:open="histOpen" kind="page" :resource-id="ed.pageId" :locale="ed.locale" :can-restore="!ed.readOnly" @restored="onRestored" />
  </header>
</template>

<style scoped>
.ed-top :deep(.ed-l) { gap: 2px; }
.ed-top .pg-sw { flex: 1 1 0; min-width: 0; max-width: none; padding-inline: 4px 0; gap: 2px; font-size: .875rem; }
.ed-top .pg-t { flex: 1; }
.ed-pubw { display: inline-flex; }
@media (min-width: 768px) {
  .ed-top :deep(.ed-l) { gap: 8px; }
  .ed-top .pg-sw { flex: 0 1 auto; max-width: 300px; padding-inline: 10px 8px; gap: 6px; font-size: var(--t-md); }
  .ed-top .pg-t { flex: initial; }
}
.pg-t { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; line-height: 1.2; text-align: left; }
/* a phone: the name wraps to two lines (the second one is free now that the state is a dot) and is cut with an ellipsis after that, so a short name like «О компании» shows whole on 320 px; the name shrinks with the bar */
.pg-t b { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; max-width: 100%; overflow: hidden; white-space: normal; word-break: break-word; font-weight: 650; }
@media (min-width: 768px) {
  .pg-t b { display: block; -webkit-line-clamp: unset; text-overflow: ellipsis; white-space: nowrap; word-break: normal; } /* a desktop: one line, ellipsis */
}
/* the dot sits over the corner of the name button and takes no width: the name gets all of it (320 px). The button of PrimeVue is position:relative */
.st-dot { position: absolute; top: 7px; right: 4px; width: 8px; height: 8px; border-radius: 50%; background: var(--green); box-shadow: 0 0 0 2px var(--sheet, #fff); }
.st-dot { box-sizing: border-box; } /* the palette of .ls-dot (LanguageSelect): published green, changes magenta, draft a magenta ring */
.st-dot[data-state="changed"] { background: var(--mag); }
.st-dot[data-state="draft"] { background: var(--sheet, #fff); border: 1.5px solid var(--mag); }
.st-dot[data-state="awaiting"] { background: var(--amber); }
.st-dot[data-state="busy"] { background: var(--cy); }
.st-dot[data-state="error"] { background: var(--red); }
.save-st[data-s="error"] { color: var(--red); font-weight: 560; }
/* 1280-1400 px: the secondary buttons keep their icon only: the label is cut out visually, the name stays (aria-label) */
@media (width < 1400px) {
  .ed-top { gap: 8px; padding: 0 12px; }
}
@media (768px <= width < 1400px) {
  .ed-sec :deep(.p-button-label), .ed-sec :deep(.p-togglebutton-label), .dev-t { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .ed-sec { gap: 0; }
}
/* a multilingual site adds the language select and the version chip on the left: the secondary buttons keep their icon only up to 1560 px, so the page name still has room */
@media (1400px <= width < 1560px) {
  .ed-top.multi .ed-sec :deep(.p-button-label), .ed-top.multi .ed-sec :deep(.p-togglebutton-label), .ed-top.multi .dev-t { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .ed-top.multi .ed-sec { gap: 0; }
}
</style>
