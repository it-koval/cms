// What main.js imports once the language of the interface is loaded: the app itself. Everything below may call t() at the top of its modules.
// Screen and runtime failures offer a manual reload; startup failures return to the entry's fallback.
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router/index.js'
import { initApp } from './stores/app.js'
import { installPlugins } from './plugins/registry.js'
import { loadPluginScripts } from './plugins/scripts.js'
import { boot } from '@/api/http.js'
import BootError from './components/ui/BootError.vue'
import { installPrimeVue } from './primevue/install.js'
import { reportFailure } from './utils/loadFailure.js'

const onPreloadError = (event) => reportFailure(event.payload)

export async function start() {
  window.addEventListener('vite:preloadError', onPreloadError)
  // `npm run dev:mock` (VITE_MOCK=1): the API is answered by src/mock/ in the browser, no PHP server needed. Not in a build without the variable: the branch is cut out.
  if (import.meta.env.VITE_MOCK === '1') await (await import('./mock/install.js')).installMock()

  await installPlugins() // window.ITK: plugins of the site register here (plugins/registry.js); with plugins on the page ITK.ui (plugins/uiKit.js) is loaded first
  const plugins = loadPluginScripts() // their scripts start now that ITK is ready; a route of a plugin must exist before the first screen is drawn
  // a role that demands the second sign-in factor: until it is on, the server answers only /admin/api/2fa, so the admin itself does not start
  const twoFactor = (boot().user && boot().user.twoFactor) || {}
  if (twoFactor.enrol) {
    // loaded only on this branch: its panel pulls InputOtp, Checkbox, Tag and Password, which the normal first screen does not use (SPEC 13.7)
    let TwoFactorEnrol
    try {
      ;({ default: TwoFactorEnrol } = await import('./views/TwoFactorEnrol.vue'))
    } catch (e) {
      // a lost chunk must not leave an empty screen: the reason and «Повторить» (a reload asks for the chunk again)
      console.error(e)
      const failed = createApp(BootError, { message: String((e && e.message) || e) })
      await installPrimeVue(failed)
      failed.mount('#app')
      return
    }
    const enrol = createApp(TwoFactorEnrol)
    await installPrimeVue(enrol)
    enrol.mount('#app')
  } else {
    await Promise.allSettled([initApp(), plugins])
    const main = createApp(App).use(router)
    main.config.errorHandler = (err) => reportFailure(err)
    await installPrimeVue(main)
    main.mount('#app')
  }
}
