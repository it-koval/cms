<script setup>
// Prototype group "theme" (P1 theme, P6 locale, P7 sizes, icons 13.2). Open #/__proto/theme. REPORT.md says what to look at.
// The page sets the site variables the way the shell does (applyTheme), adds the SPEC 3.1 rules (protoCss.js) and shows the same
// components in every state. "Run all checks" measures them in this browser for five brands and three radii.
import { onBeforeUnmount, reactive, ref } from 'vue'
import { applyTheme } from '@/utils/theme.js'
import tokensCss from '@/styles/tokens.css?raw'
import { ensureMatchMedia } from './matchMedia.js'
import { PROTO_CSS } from './protoCss.js'
import ButtonMatrix from './ButtonMatrix.vue'
import ChecksPanel from './ChecksPanel.vue'
import DtPreview from './DtPreview.vue'
import FieldMatrix from './FieldMatrix.vue'
import IconsPanel from './IconsPanel.vue'
import LocalePanel from './LocalePanel.vue'
import SizesPanel from './SizesPanel.vue'
import { BRANDS, loadTokens, themeVars } from './siteTheme.js'

loadTokens(tokensCss)
// jsdom (the scaffold test mounts this page) has no matchMedia and PrimeVue's Select calls it on mount
ensureMatchMedia()
const theme = reactive({ brand: BRANDS.default, radius: 6 })
const draft = { brand: BRANDS.purple, accent: '#C8217A', radius: 16 }
const target = ref(null)
const fields = ref(null)
let touched = []

const style = document.createElement('style')
style.id = 'proto-theme-css'
style.textContent = PROTO_CSS
document.head.appendChild(style)

/** Sets the variables of a theme on :root, as applyTheme does after a save in the real admin. */
async function apply(next) {
  Object.assign(theme, next)
  const vars = themeVars(theme)
  touched = Object.keys(vars)
  applyTheme({ vars })
}
apply({})

onBeforeUnmount(() => {
  style.remove()
  touched.forEach((name) => document.documentElement.style.removeProperty(name))
})
</script>

<template>
  <section ref="target" class="th">
    <h1>Theme prototype</h1>
    <p class="muted">Resize the window to 375 / 320 / 1280 px. Brand: <b data-th="brand">{{ theme.brand }}</b>, radius {{ theme.radius }}px.</p>

    <h2>Theme</h2>
    <div class="row">
      <button v-for="(hex, name) in BRANDS" :key="name" type="button" class="pick" :data-brand="name" @click="apply({ brand: hex })"><i :style="{ background: hex }" /> {{ name }}</button>
      <input type="color" :value="theme.brand" aria-label="Brand color" @input="apply({ brand: $event.target.value })">
      <button v-for="r in [0, 6, 16]" :key="r" type="button" class="pick" :data-radius="r" @click="apply({ radius: r })">r {{ r }}</button>
    </div>

    <h2>1. Checks (live)</h2>
    <ChecksPanel :target="target" :apply="apply" :fields="fields" />

    <h2>2. Buttons</h2>
    <ButtonMatrix />

    <h2>3. Fields, messages, tags, dialog mask</h2>
    <FieldMatrix ref="fields" />

    <h2>4. Theme preview with dt (draft: purple, radius 16, inside the box)</h2>
    <DtPreview :draft="draft" />

    <h2>5. Sizes (SPEC rules as written)</h2>
    <SizesPanel />
    <h2>5b. Sizes with the padding proposal</h2>
    <SizesPanel fix />

    <h2>6. Locale</h2>
    <LocalePanel />

    <h2>7. Icons (SPEC 13.2)</h2>
    <IconsPanel />
  </section>
</template>

<style scoped>
.th { display: flex; flex-direction: column; gap: 10px; padding-bottom: 80px; }
.th h1 { font-size: var(--t-lg); }
.th h2 { font-size: var(--t-md); margin-top: 14px; }
.row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.pick { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--hair); background: var(--sheet); border-radius: var(--r); padding: 6px 10px; }
.pick i { width: 14px; height: 14px; border-radius: 3px; display: inline-block; }
</style>
