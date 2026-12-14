// The entry of the admin. The catalogue of the language comes first and the app is imported after it, so t() works at the top of any module of the app (constants, schemas, the menu):
// this file imports nothing that calls it. The global styles stay here, in the entry the shell reads from the manifest (the font of the sign-in pages is found through them).
import './styles/layers.css' // first: the order of the CSS layers is the order of their first mention (SPEC 3.3)
import './styles/reset.css'
import '@fontsource-variable/golos-text' // Golos Text, served by the admin itself (no request to Google Fonts)
import './styles/tokens.css'
import './styles/base.css'
import './styles/views.css'
import './styles/editor.css'
import './styles/responsive.css'
import './styles/prime.css'
import { initI18n } from './i18n/index.js'
import { showBootFailure } from './bootFailure.js'

// a catalogue that did not arrive must not leave a white page: the screen then shows keys, and the reason is in the console
// a failed start shows a message with a reload button
initI18n().catch((e) => console.error(e)).then(() => import('./start.js')).then(({ start }) => start()).catch(showBootFailure)
