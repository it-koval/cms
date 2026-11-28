// Helpers of the tests of fields (jsdom): the stubs PrimeVue asks the browser for, and a mount that installs PrimeVue the way the app does.
// Import it in a test file with `// @vitest-environment jsdom`.
import { nextTick } from 'vue'
import { mountWithPrimeVue, resetOverlays } from '@/test/mountWithPrimeVue.js'

if (!window.matchMedia) {
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  globalThis.ResizeObserver = window.ResizeObserver
}
// PrimeVue asks `el.offsetParent !== null` whether a panel is visible; jsdom has no layout and always answers null
Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return this.parentNode } })
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
window.CSS ||= {}
window.CSS.escape ||= (value) => String(value).replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`)

/** Waits for Vue, the timers of PrimeVue (an overlay shows on a timer) and the microtasks. */
export async function settle() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 5))
  await nextTick()
}

/** Mounts a field component with PrimeVue. Returns what mountWithPrimeVue returns. `props` may be a reactive object: a change of it re-renders the field. */
export async function mountField(component, props, { provide = {}, slots } = {}) {
  const m = await mountWithPrimeVue(component, { props, slots, overlays: true, global: { provide } })
  await settle()
  return m
}

export { resetOverlays }

/** The text a native or PrimeVue input would have after the person types `value`: sets it and sends `input`. */
export async function typeInto(input, value) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
}

/** The options of an open Select / Listbox panel, in the body. */
export const optionEls = () => [...document.body.querySelectorAll('li[role=option]')]

/** Opens a Select by its combobox and picks the option with this text. */
export async function pickOption(combobox, text) {
  if (combobox.getAttribute('aria-expanded') !== 'true') combobox.click() // a click on an open Select closes it
  await settle()
  const li = optionEls().find((n) => n.textContent.trim() === text)
  if (!li) throw new Error(`no option «${text}» among ${optionEls().map((n) => n.textContent.trim())}`)
  li.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) // Select takes an option on mousedown
  await settle()
}
