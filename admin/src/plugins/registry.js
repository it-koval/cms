// The plugin registry: how a package of a site (its own admin script, added with Registry::adminAssets(js: [...]) on the server) extends this admin.
//
//   window.ITK.registerPlugin({
//     fields:  { 'color': ColorField },                       field types: a field of the schema with t: 'color' is drawn by this component
//     panels:  { 'reports': ReportsPanel },                   screens: a menu item (NavItem::make('Отчёты', '/x/reports')) opens #/x/reports with this component
//     actions: { 'tours:export': async (ctx) => {...} },      client side of an action: 'resource:action' or just 'action'
//     previews: { 'tours': TourCard },                         the card on the record page of a collection (props: cfg, data); without one the core draws a plain card
//     widgets: { 'stats': StatsCard },                         a block on «Сегодня» (props: locale): the component draws its own Card (ITK.ui.Card)
//     editorActions: { 'check': { label: 'Проверить', run(ctx) {...} } },   a button in the top bar of the page editor (see plugins/state.js, src/README.md)
//   })
//   window.ITK.addRoute({ path: '/reports/:id?', component: ReportPage, meta: { title: 'Отчёт' } })   a route of its own (plugins/routes.js)
//
// The server shell defines a stub `window.ITK = { plugins: [], registerPlugin }` BEFORE this bundle and keeps the plugin scripts inert in <template id="itk-plugins">: installPlugins() (called
// once from start.js, async) takes what the stub collected, from then on registerPlugin() works at once, and loadPluginScripts() starts the scripts, in their order. Registering is live: the maps are reactive, so a plugin that arrives after the first screen
// is drawn still shows up. A broken plugin definition is skipped, it never breaks the admin.
// What a plugin can use (window.ITK): version (the contract, semver), vue (the whole of Vue: h, ref, reactive, computed, watch, ... and everything the compiled .vue files of a plugin
// import, the same Vue as the admin, so reactivity is shared), http (the API client with the CSRF token), toast, confirm, openDialog (mounts plugin content in an admin dialog), i18n ({ t, locale, add(locale, messages): the language of the
// interface and the plugin's own texts), ui (the PrimeVue components and the building blocks of the admin, see plugins/uiKit.js; there on the first line of a plugin script, later `await ITK.loadUi()`), loadUi, addRoute.
// The types of all this: admin/types/itk.d.ts.
import * as Vue from 'vue'
import { http } from '@/api/http.js'
import { addMessages, locale, t } from '@/i18n/index.js'
import { router } from '@/router/index.js'
import { toast } from '@/components/ui/useToast.js'
import { confirm } from '@/components/ui/useConfirm.js'
import { openDialog, setUiLoader } from './dialogs.js'
import { addPluginRoute } from './routes.js'
import { ITK_VERSION, registerPlugin, registeredPlugins } from './state.js'

let uiLoading = null

/** window.ITK.loadUi(): loads src/plugins/uiKit.js once and puts the result into window.ITK.ui. Every call answers the same object. */
export function loadUi() {
  if (!uiLoading) {
    uiLoading = import('./uiKit.js').then(({ UI }) => {
      if (typeof window !== 'undefined' && window.ITK) window.ITK.ui = UI
      return UI
    }, (error) => { uiLoading = null; throw error }) // a lost chunk may be asked for again
  }
  return uiLoading
}

/** True when the page brings plugin scripts (<template id="itk-plugins">) or the stub has collected registrations: only then is uiKit.js worth downloading at the start. */
const hasPlugins = (queued) => queued.length > 0
  || (typeof document !== 'undefined' && !!document.getElementById('itk-plugins')?.content?.querySelector('script[src]'))

/**
 * Called once from start.js, before the app starts: takes over window.ITK and the plugins that registered before this bundle ran.
 * With plugins on the page it waits for uiKit.js, so ITK.ui is ready on the first line of a plugin script; without them uiKit.js is not requested at all (ITK.ui appears with ITK.loadUi()).
 */
export async function installPlugins() {
  if (typeof window === 'undefined') return
  const ITK = (window.ITK = window.ITK || {})
  const queued = Array.isArray(ITK.plugins) ? ITK.plugins.splice(0) : []
  const start = registeredPlugins()
  ITK.version = ITK_VERSION
  ITK.plugins = start
  ITK.registerPlugin = registerPlugin
  ITK.addRoute = (route) => addPluginRoute(router, route)
  ITK.vue = Vue
  ITK.http = http
  ITK.toast = toast
  ITK.confirm = confirm
  setUiLoader(() => Promise.all([loadUi(), import('@/components/ui/PluginDialogFrame.vue')]))
  ITK.openDialog = openDialog
  ITK.i18n = { t, get locale() { return locale }, add: addMessages }
  ITK.loadUi = loadUi
  // a lost chunk must not keep the admin from starting: ITK.ui stays undefined, the plugins are still registered and ITK.loadUi() may ask for the chunk again
  if (hasPlugins(queued)) {
    try { await loadUi() } catch (error) { console.error('ITK.ui: uiKit.js did not load', error) }
  }
  queued.forEach(registerPlugin)
}
