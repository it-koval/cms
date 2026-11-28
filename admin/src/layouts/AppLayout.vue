<script setup>
// The shell around every screen except /login and the page editor: left cyan rail + content.
// Rail: site name and «Открыть сайт», the menu (app.nav: built by the SERVER for this person from the resources of the site, its extensions and the core items — see below),
// «Язык контента» select (LanguageSelect, only on a site with 2+ languages): sets app.locale, the language Pages, Collections, Settings texts and Menus work in.
// bottom: the current user (a click opens «Мой профиль»), «Выйти» and the product mark.
// THE MENU is data: nav = [{ key, group, icon, order, items:[{ key, label, to, icon, order, badge?, sub? }] }], already sorted and already limited to what the person may open.
// A group with a name gets a small heading (and its icon); a group without one (the core items «Сегодня», «Страницы»…, «Настройки») is drawn as a plain list. An item with `sub` is a quick link
// under the item before it. `to` is a route of this admin and may carry a query (/pages?template=product). The item that is ON is the most specific one that matches the route
// (the longest path, then the most query keys), so «Страницы» is not lit while «Товары» is. A new collection class, a NavItem of an extension: they appear here by themselves.
// RIGHTS: the server already left out what the person may not open; a deep link to a section the role does not include still shows «Нет доступа» instead of the screen
// (the screen is not mounted at all). The same check, per action, lives in the screens (can() of stores/app.js).
import { computed, defineAsyncComponent, h, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import Toolbar from 'primevue/toolbar'
import Icon from '@/components/ui/Icon.vue'
import LanguageSelect from '@/components/ui/LanguageSelect.vue'
import NoAccess from '@/components/ui/NoAccess.vue'
import NotificationBell from '@/components/notifications/NotificationBell.vue'
import RailContent from './RailContent.vue'
import { app, can, anySettings, switchContentLocale } from '@/stores/app.js'
import { useLayer } from '@/components/ui/overlayStack.js'
import { useToast } from '@/components/ui/useToast.js'
import { tip } from '@/primevue/tip.js'
import { vp } from '@/utils/viewport.js'
import { isMulti } from '@/utils/locales.js'
import { t } from '@/i18n/index.js'
import { getCollectionConfig } from '@/schema/collections.js'
import { NAV, itemAreas, resolveTab } from '@/components/settings/settingsSchema.js'

const route = useRoute()

/* ---------- the menu ---------- */
const parseTo = (to) => {
  const [path, q = ''] = String(to).split('?')
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(q)) }
}
const matches = (to) => {
  const { path, query } = parseTo(to)
  const onPath = path === '/' ? route.path === '/' : route.path === path || route.path.startsWith(path + '/')
  const keys = Object.keys(query)
  if (!onPath || !keys.every((k) => String(route.query[k] ?? '') === query[k])) return -1
  return path.length * 10 + keys.length
}
const items = computed(() => app.nav.flatMap((g) => g.items))
const activeKey = computed(() => {
  let best = ''
  let score = -1
  items.value.forEach((it) => {
    const m = matches(it.to)
    if (m > score) { score = m; best = it.key }
  })
  return best
})
/* rows of the rail: a heading, a link, or a block of quick links (`sub`) that belongs to the link before it */
const rows = computed(() => {
  const out = []
  app.nav.forEach((g) => {
    if (g.group) out.push({ type: 'head', key: 'h:' + g.key, label: g.group, icon: g.icon })
    g.items.forEach((it) => {
      if (it.sub && out.length && out[out.length - 1].type !== 'head') {
        const last = out[out.length - 1]
        if (last.type === 'sub') last.items.push(it)
        else out.push({ type: 'sub', key: 's:' + it.key, items: [it] })
      } else out.push({ type: 'link', key: it.key, item: it })
    })
  })
  return out
})
const showSettings = computed(() => anySettings())

/* the section the route belongs to; `denied` = the role does not include it */
const need = computed(() => {
  const r = route
  switch (r.name) {
    case 'pages': return { area: 'pages', what: t('core.area_pages') }
    case 'collection':
    case 'collection-item': { const cfg = getCollectionConfig(r.params.col); return cfg ? { area: 'col:' + cfg.key, what: cfg.title } : null }
    case 'requests': return { area: 'requests', what: t('core.area_requests') }
    case 'media': return { area: 'media', what: t('core.area_media') }
    case 'health': return { area: 'dev', what: t('core.area_health') }
    case 'settings': {
      const tab = resolveTab(r.params.tab)
      const it = tab && NAV.flatMap((n) => n.items).find((x) => x.key === tab.item)
      return it ? { areas: tab.group ? ['set:' + tab.group] : itemAreas(it), what: t('core.nav_settings_item', { name: it.label }) } : { any: true, what: t('core.area_settings') }
    }
    default: return null
  }
})
const denied = computed(() => {
  const n = need.value
  if (!n || !app.user) return false
  return n.any ? !showSettings.value : n.areas ? !n.areas.some((a) => can(a)) : !can(n.area)
})

/* ---------- phone and tablet: the rail is a Drawer (burger in the top bar), desktop keeps it on the left ---------- */
const navOpen = ref(false)
const drawerOn = computed(() => vp.compact && navOpen.value)
const closeNav = () => { navOpen.value = false }
// the coordinator (SPEC 7.1): Esc, the focus on the current item when it opens, back on the burger when it closes; the page does not scroll under it
const layer = useLayer({ close: closeNav, initial: '[aria-current=page]', scrollLock: true })
watch(() => route.fullPath, closeNav) // a tap on a link: the screen changes, the drawer goes away
watch(() => vp.compact, (v) => { if (!v) closeNav() }) // rotated or resized to a desktop window
// on a phone the content language is in the top bar (two touches: the select, the language), not behind the burger
const barLang = computed(() => vp.phone && isMulti())
// the title of the top bar: the menu item the screen belongs to («Поездки» for a record of the collection too)
const barTitle = computed(() => {
  const it = items.value.find((x) => x.key === activeKey.value)
  return (it && it.label) || (route.meta && route.meta.title) || app.siteInfo.name
})
const openNav = (event) => { layer.remember(event?.currentTarget); navOpen.value = true }

/* «Мой профиль» */
// The dialog and its PrimeVue parts (Password, Select, InputOtp, ...) are not on the first screen: the chunk loads when «Мой профиль» is opened for the first time (SPEC 13.7); it stays mounted afterwards so that it can close with its animation.
// A chunk that did not load (offline, a new build replaced the files): a toast says so, the dialog is unmounted, and the next click on «Мой профиль» asks for the chunk again.
const profileOpen = ref(false)
const profileSeen = ref(false)
const toast = useToast()
const ProfileDialog = defineAsyncComponent({
  loader: () => import('@/components/ui/ProfileDialog.vue'),
  errorComponent: { render: () => h('span', { hidden: true }) },
  onError: (_error, _retry, fail) => {
    toast.error(t('core.profile_load_failed'))
    profileOpen.value = false
    profileSeen.value = false
    fail()
  },
})
const openProfile = () => { profileOpen.value = true; profileSeen.value = true; closeNav() }
</script>

<template>
  <div class="app">
    <header class="appbar">
      <Toolbar class="appbar-tb" :pt="{ root: { role: 'none' } }">
        <template #start>
          <Button
            v-tooltip.bottom="tip(t('core.nav_open_menu'))" class="appbar-b" variant="text" :aria-label="t('core.nav_open_menu')" aria-haspopup="dialog" :aria-controls="navOpen ? 'rail' : undefined"
            :aria-expanded="navOpen" @click="openNav"
          ><Icon name="menu" size="s20" /></Button>
        </template>
        <template #center><div class="appbar-t">{{ barTitle }}</div></template>
        <template #end>
          <LanguageSelect v-if="barLang" :model-value="app.locale" :languages="app.languages.list" :label="t('core.nav_content_language')" variant="rail" @update:model-value="switchContentLocale" />
          <NotificationBell v-if="vp.compact" />
        </template>
      </Toolbar>
    </header>
    <Drawer
      v-if="vp.compact" v-model:visible="navOpen" v-bind="layer.bind" class="itk-rail-drawer" position="left" modal dismissable :block-scroll="true" :show-close-icon="true"
      :close-on-escape="false" :close-button-props="{ 'aria-label': t('core.nav_close_menu') }" :aria-label="t('core.nav_menu_dialog')"
    >
      <nav id="rail" class="itk-rail-col" :aria-label="t('core.nav_sections')">
        <RailContent :rows="rows" :active-key="activeKey" :hide-language="barLang" @profile="openProfile" />
      </nav>
    </Drawer>
    <nav v-else id="rail" class="rail" :aria-label="t('core.nav_sections')">
      <RailContent :rows="rows" :active-key="activeKey" bell @profile="openProfile" />
    </nav>
    <main id="view" class="main" :inert="drawerOn ? true : undefined"><NoAccess v-if="denied" :what="need.what" /><slot v-else /></main>
    <ProfileDialog v-if="profileSeen" v-model:open="profileOpen" />
  </div>
</template>

<style>
.lang-sw{padding:0 8px 12px;margin-bottom:2px}
/* the bell of notifications in the corner of the site block; the name keeps clear of it */
.site-id{position:relative}
.site-id .bell-wrap{position:absolute;top:0;right:4px}
.site-id .nm,.site-id .dm{padding-right:40px}
/* below 1200 px the bell is 44 px (responsive.css, layer itk-admin): this <style> is outside any layer, so it repeats that override */
@media (max-width:1199px){.rail .site-id .nm,.rail .site-id .dm,.itk-rail-drawer .site-id .nm,.itk-rail-drawer .site-id .dm{padding-right:44px}}
/* LanguageSelect in the top bar of a phone: the code only (TR), the name stays in the accessible name; as wide as its content. Outside a layer, as the rules of LanguageSelect it overrides */
.appbar .ls.ls-rail{display:inline-flex;width:auto;flex:none}
.appbar .ls.ls-rail .p-select.ls-btn{width:auto}
.appbar .ls.ls-rail .ls-nm{display:none}
.appbar .ls.ls-rail .ls-btn .ls-tag::after{content:none}
/* a heading of a group of the menu («Коллекции», «Плагины»…): quiet, small caps, the links of the group follow */
.nav .nav-h{display:flex;align-items:center;gap:6px;margin:14px 0 2px;padding:0 10px;font-size:var(--t-xs);font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:var(--rail-ink-2)}
.nav .nav-h:first-child{margin-top:4px}
/* the user line: the name area opens «Мой профиль» (a Button of PrimeVue, text) */
.userline .who{margin-left:0;display:flex;align-items:center;justify-content:flex-start;gap:9px;min-width:0;flex:1;text-align:left;padding:3px 6px 3px 3px;border-radius:var(--r);color:var(--rail-ink)}
.userline .who:hover{background:color-mix(in srgb,var(--brand-ink) 12%,transparent);color:var(--brand-ink)}
.userline .who .p-avatar{flex:none;background:color-mix(in srgb,var(--brand-ink) 20%,transparent);color:var(--brand-ink)}
.who-t{display:flex;flex-direction:column;min-width:0;line-height:1.25}
.who-t b{font-weight:600;color:var(--brand-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who-t i{font-style:normal;font-size:var(--t-xs);color:var(--rail-ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.userline .out{margin-left:auto;flex:none}
</style>
