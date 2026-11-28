// PrimeVue for both mount points of the admin (SPEC 2.2): the main app and the screen of the compulsory 2FA enrolment both call installPrimeVue(app) from src/start.js,
// and the test helper (src/test/mountWithPrimeVue.js) calls the same function. There is no other way to install it.
// Components are never registered globally: each file imports `primevue/<component>` itself (SPEC 2.3). Only the `tooltip` directive and the two services are global.
//
// Colors: the preset (preset.js) holds var(--name) strings, the CSS variables come from the site theme. Do NOT hand palette() / updatePrimaryPalette() of @primeuix a var() string:
// palette() reads its argument as a hex color and turns var(--brand) into rubbish. Whatever is passed to them later must be a ready hex value (read with getComputedStyle).
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import Tooltip from 'primevue/tooltip'
import 'primeicons/primeicons.css' // the glyph font of the icons: vite.config.js keeps only the woff2 file of it in the build
import { ItkPreset } from './preset.js'
import { primeLocale } from './locale.js'

/** The order of the CSS layers (SPEC 3.3). The first line of src/styles/layers.css says the same; layers.test.js compares them. */
export const LAYER_ORDER = 'itk-reset, primevue, itk-admin, itk-plugins'

/**
 * The configuration of PrimeVue. `locale` is the loaded PrimeVue messages (primeLocale()).
 * z-index: our own layers stay below 1000 (the editor's panel is 250, the toasts 300), PrimeVue raises each next overlay by itself.
 */
export const primeConfig = (locale) => ({
  theme: {
    preset: ItkPreset,
    options: {
      prefix: 'p',
      darkModeSelector: false,
      cssLayer: { name: 'primevue', order: LAYER_ORDER },
    },
  },
  ripple: false,
  inputVariant: 'outlined',
  ...(locale ? { locale } : {}), // an undefined `locale` would overwrite PrimeVue's own default texts
  zIndex: { modal: 1100, overlay: 1000, menu: 1000, tooltip: 1100 },
})

/**
 * Installs PrimeVue, ToastService, ConfirmationService and the tooltip directive on `app`. Resolves when the messages of the interface language are loaded.
 * `theme` replaces config.theme when given: the tests pass 'none' (no styles are injected into the document).
 */
export async function installPrimeVue(app, { theme } = {}) {
  // The messages live in the same i18n-<language> chunk as the catalogue. When that chunk did not arrive, main.js goes on to show the keys (no white page),
  // so a failed locale must not stop the install either: without `locale` PrimeVue uses its built-in English texts.
  const locale = await primeLocale().catch((error) => { console.error(error) })
  const config = primeConfig(locale)
  app.use(PrimeVue, theme === undefined ? config : { ...config, theme })
  app.use(ToastService)
  app.use(ConfirmationService)
  app.directive('tooltip', Tooltip)
  return app
}
