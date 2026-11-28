// PrimeVue for the prototypes only: the main admin does not install it (stage E0). Used by ProtoShell.vue (the #/__proto route) and by testing.js.
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import Tooltip from 'primevue/tooltip'
import 'primeicons/primeicons.css'
import { locale as interfaceLocale } from '@/i18n/index.js'
import { ItkPreset } from './preset.js'

// primelocale ships one module per language; the admin's interface languages are en, ru, kk.
const loaders = {
  en: () => import('primelocale/js/en.js').then((m) => m.en),
  ru: () => import('primelocale/js/ru.js').then((m) => m.ru),
  kk: () => import('primelocale/js/kk.js').then((m) => m.kk),
}

/** PrimeVue messages for an interface language code (falls back to en). */
export async function loadPrimeLocale(code = interfaceLocale) {
  return (loaders[code] || loaders.en)()
}

const installed = new WeakSet()

/** Installs PrimeVue Config, services and the Tooltip directive on `app` once. Resolves when the locale is loaded. */
export async function installProto(app, { code } = {}) {
  if (installed.has(app)) return app
  installed.add(app)
  const locale = await loadPrimeLocale(code)
  app.use(PrimeVue, { theme: { preset: ItkPreset, options: { darkModeSelector: false } }, locale })
  app.use(ToastService)
  app.use(ConfirmationService)
  app.directive('tooltip', Tooltip)
  return app
}
