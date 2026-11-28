// The live checks of the "theme" page, for a REAL browser (jsdom cannot evaluate var() across scopes, color-mix or media queries the way a browser does).
// Each check compares a computed style of a real PrimeVue element with what the same site variable computes to (a probe element given `color: var(--x)`).
// Rows: { group, id, theme, expected, actual, ok, note }.
import { nextTick } from 'vue'
import { contrast, parseColor, sameColor } from './cssResolve.js'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const fmt = (c) => (c.a < 1 ? `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${+c.a.toFixed(2)})` : `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`)

/** What `expr` (var(--x), color-mix(...), a color) computes to on `host`. */
export function probe(expr, host = document.body, prop = 'color') {
  const el = document.createElement('span')
  el.style[prop] = expr
  host.appendChild(el)
  const value = getComputedStyle(el)[prop]
  el.remove()
  return parseColor(value)
}

export const style = (el, prop) => getComputedStyle(el)[prop]

const colorRow = (rows, group, id, theme, el, prop, expr, host) => {
  if (!el) { rows.push({ group, id, theme, expected: expr, actual: 'element not found', ok: false }); return }
  const expected = probe(expr, host || el.parentElement || document.body)
  const actual = parseColor(style(el, prop))
  rows.push({ group, id: `${id} ${prop}`, theme, expected: `${fmt(expected)} = ${expr}`, actual: fmt(actual), ok: sameColor(actual, expected) })
}

const contrastRow = (rows, group, id, theme, fg, bg, min = 4.5, note = '') => {
  const ratio = contrast(fg, bg)
  rows.push({ group, id, theme, expected: `>= ${min}:1`, actual: `${ratio.toFixed(2)}:1`, ok: ratio >= min, note })
}

/** Button cases of ButtonMatrix.vue: [data-case, background expr | null (transparent), text expr, border expr | null]. */
export const BUTTON_CASES = [
  ['primary', 'var(--brand)', 'var(--brand-ink)', 'var(--brand)'],
  ['secondary', 'var(--sheet)', 'var(--ink)', 'var(--hair)'],
  ['danger', 'var(--red)', 'var(--itk-danger-ink)', 'var(--red)'],
  ['text', null, 'var(--brand-text)', null],
  ['link', null, 'var(--brand-text)', null],
  ['outlined-primary', null, 'var(--brand-text)', null],
  ['outlined-danger', null, 'var(--red)', 'var(--hair)'],
  ['text-secondary', null, 'var(--ink-2)', null],
  ['text-danger', null, 'var(--red)', null],
]

/** Colors of the Button matrix and the contrast of its text (normal state) for the theme that is applied now. */
export function checkButtons(root, theme) {
  const rows = []
  for (const [name, bg, fg, border] of BUTTON_CASES) {
    const el = root.querySelector(`[data-case="${name}"]`)
    if (!el) { rows.push({ group: 'button', id: name, theme, expected: 'element', actual: 'not found', ok: false }); continue }
    if (bg) colorRow(rows, 'button', name, theme, el, 'backgroundColor', bg)
    else rows.push({ group: 'button', id: `${name} backgroundColor`, theme, expected: 'transparent', actual: fmt(parseColor(style(el, 'backgroundColor'))), ok: parseColor(style(el, 'backgroundColor')).a === 0 })
    colorRow(rows, 'button', name, theme, el, 'color', fg)
    if (border) colorRow(rows, 'button', name, theme, el, 'borderTopColor', border)
    const text = parseColor(style(el, 'color'))
    const own = bg ? parseColor(style(el, 'backgroundColor')) : null
    const sheet = probe('var(--sheet)')
    contrastRow(rows, 'contrast', `${name}: text on ${bg ? 'its own background' : 'white sheet'}`, theme, text, own || sheet)
    if (!bg) contrastRow(rows, 'contrast', `${name}: text on page ground`, theme, text, probe('var(--ground)'), 4.5, 'information: the server checks --brand-text against white and --brand-50, not against --ground')
  }
  return rows
}

/** Radius follows --r on Button and InputText (SPEC 3.4.3). */
export function checkRadius(root, theme, r) {
  const rows = []
  for (const [id, sel] of [['button', '[data-case="primary"]'], ['inputtext', '[data-th="input"]']]) {
    const el = root.querySelector(sel)
    const actual = el ? style(el, 'borderTopLeftRadius') : 'not found'
    rows.push({ group: 'radius', id: `${id} radius at --r ${r}px`, theme, expected: `${r}px`, actual, ok: actual === `${r}px` })
  }
  return rows
}

/** Components other than Button: input focus ring, Message, Tag, Badge, ToggleSwitch, Select selected option, Dialog mask. */
export async function checkComponents(root, theme, { selectRef, dialogOpen, dialogClose }) {
  const rows = []
  const q = (s) => root.querySelector(s)
  const input = q('[data-th="input"]')
  colorRow(rows, 'input', 'InputText background', theme, input, 'backgroundColor', 'var(--sheet)')
  colorRow(rows, 'input', 'InputText border', theme, input, 'borderTopColor', 'var(--ctl)')
  colorRow(rows, 'input', 'InputText text', theme, input, 'color', 'var(--ink)')
  if (input) {
    input.focus()
    await wait(50)
    if (document.hasFocus() && input.matches(':focus')) {
      colorRow(rows, 'input', 'InputText focused border', theme, input, 'borderTopColor', 'var(--cy)')
      const shadow = style(input, 'boxShadow').replace(/\s/g, '')
      const cy100 = fmt(probe('var(--cy-100)')).replace(/\s/g, '')
      rows.push({ group: 'input', id: 'InputText focused ring (box-shadow 0 0 0 3px var(--cy-100))', theme, expected: `contains ${cy100} 3px`, actual: shadow, ok: shadow.includes(cy100) && shadow.includes('3px') })
    } else {
      rows.push({ group: 'input', id: 'InputText focused border and ring', theme, expected: 'var(--cy) border, 3px var(--cy-100) ring', actual: 'skipped: this window has no keyboard focus (click into the page and run again)', ok: true, skip: true })
    }
    input.blur()
  }
  colorRow(rows, 'message', 'Message error', theme, q('[data-th="msg-error"]'), 'backgroundColor', 'var(--red-50)')
  colorRow(rows, 'message', 'Message error', theme, q('[data-th="msg-error"]'), 'color', 'var(--red)')
  colorRow(rows, 'message', 'Message info', theme, q('[data-th="msg-info"]'), 'backgroundColor', 'var(--cy-50)')
  colorRow(rows, 'message', 'Message info', theme, q('[data-th="msg-info"]'), 'color', 'var(--cy-dd)')
  colorRow(rows, 'tag', 'Tag primary', theme, q('[data-th="tag-primary"]'), 'backgroundColor', 'var(--cy)')
  colorRow(rows, 'tag', 'Tag primary', theme, q('[data-th="tag-primary"]'), 'color', 'var(--brand-ink)')
  colorRow(rows, 'tag', 'Tag secondary', theme, q('[data-th="tag-secondary"]'), 'backgroundColor', 'var(--hair-2)')
  colorRow(rows, 'tag', 'Tag danger', theme, q('[data-th="tag-danger"]'), 'backgroundColor', 'var(--red-50)')
  colorRow(rows, 'tag', 'Tag success', theme, q('[data-th="tag-success"]'), 'backgroundColor', 'var(--green-50)')
  colorRow(rows, 'badge', 'Badge', theme, q('[data-th="badge"]'), 'backgroundColor', 'var(--accent)')
  colorRow(rows, 'badge', 'Badge', theme, q('[data-th="badge"]'), 'color', 'var(--accent-ink)')
  colorRow(rows, 'switch', 'ToggleSwitch on (slider)', theme, q('[data-th="switch-on"] .p-toggleswitch-slider'), 'backgroundColor', 'var(--brand)')
  if (selectRef?.value) {
    selectRef.value.show()
    await wait(200)
    const sel = document.querySelector('.p-select-overlay .p-select-option[aria-selected="true"]')
    // the open list focuses the selected option: Aura uses highlight.focus.* for it (--cy-100 / --cy-dd); a selected option without focus uses --cy-50 / --brand-text-d
    colorRow(rows, 'select', 'Select selected+focused option', theme, sel, 'backgroundColor', 'var(--cy-100)')
    colorRow(rows, 'select', 'Select selected+focused option', theme, sel, 'color', 'var(--cy-dd)')
    selectRef.value.hide()
    await wait(250)
  }
  dialogOpen()
  await nextTick()
  await wait(300)
  const mask = document.querySelector('.p-dialog-mask')
  colorRow(rows, 'dialog', 'Dialog mask', theme, mask, 'backgroundColor', 'var(--itk-mask-background)')
  dialogClose()
  await wait(350)
  return rows
}

/** Heights and font sizes (SPEC 3.1, P7) by the width and pointer of THIS window. `group` is '' (SPEC rules as written) or '.th-fix' (proposal). */
export function checkSizes(root, scope = '') {
  const rows = []
  const q = (s) => root.querySelector(`${scope} ${s}`.trim())
  const mm = (query) => window.matchMedia(query).matches
  const desktopBtn = mm('(min-width:1200px),(min-width:768px) and (pointer:fine)')
  const wide = mm('(min-width:768px)')
  const btnH = desktopBtn ? 34 : 44
  const smH = desktopBtn ? 28 : 44
  const fieldH = wide ? 36 : 44
  const fieldFs = wide ? 15 : 16
  const env = `${window.innerWidth}px, pointer ${mm('(pointer:coarse)') ? 'coarse' : mm('(pointer:fine)') ? 'fine' : 'none'}`
  const g = scope ? 'sizes + padding fix' : 'sizes as in SPEC'
  const h = (id, sel, want, prop = 'height', tol = 0.6) => {
    const el = q(sel)
    const actual = el ? el.getBoundingClientRect()[prop] : NaN
    rows.push({ group: g, id: `${id} ${prop}`, theme: env, expected: `${want}px`, actual: Number.isNaN(actual) ? 'not found' : `${actual.toFixed(1)}px`, ok: Math.abs(actual - want) <= tol })
  }
  const fs = (id, sel, want) => {
    const el = q(sel)
    const actual = el ? parseFloat(style(el, 'fontSize')) : NaN
    rows.push({ group: g, id: `${id} font-size`, theme: env, expected: `${+want.toFixed(2)}px`, actual: `${actual}px`, ok: Math.abs(actual - want) < 0.1 })
  }
  h('Button', '[data-size="btn"]', btnH)
  h('Button small', '[data-size="btn-sm"]', smH)
  h('Button icon-only', '[data-size="btn-icon"]', btnH, 'width')
  h('Button icon-only', '[data-size="btn-icon"]', btnH)
  h('Button small icon-only', '[data-size="btn-icon-sm"]', smH, 'width')
  h('Button small icon-only', '[data-size="btn-icon-sm"]', smH)
  for (const [id, sel] of [['InputText', '[data-size="input"]'], ['Select', '[data-size="select"]'], ['MultiSelect', '[data-size="multiselect"]'], ['DatePicker input', '[data-size="date"] input'], ['Password input', '[data-size="password"] input'], ['AutoComplete input', '[data-size="auto"] input']]) {
    h(id, sel, fieldH)
    fs(id, sel, fieldFs)
  }
  fs('Textarea', '[data-size="textarea"]', fieldFs)
  fs('Button', '[data-size="btn"]', 15)
  fs('Button small', '[data-size="btn-sm"]', 13)
  return rows
}

/**
 * The theme preview (SPEC 3.5): inside .th-prev the draft variables are set on the container; components with `dt` must show the draft, the same components
 * without `dt` show the saved theme (root variables). `draft` is the variables map of the draft theme.
 */
export function checkPreview(root, theme) {
  const rows = []
  const box = root.querySelector('[data-th="prev"]')
  if (!box) return [{ group: 'preview dt', id: 'container', theme, expected: 'element', actual: 'not found', ok: false }]
  const cases = [
    ['Button primary', '[data-prev="btn-primary"]', 'backgroundColor', 'var(--brand)'],
    ['Button primary', '[data-prev="btn-primary"]', 'color', 'var(--brand-ink)'],
    ['Button secondary', '[data-prev="btn-secondary"]', 'borderTopColor', 'var(--hair)'],
    ['Button text', '[data-prev="btn-text"]', 'color', 'var(--brand-text)'],
    ['Tag primary', '[data-prev="tag-primary"]', 'backgroundColor', 'var(--cy)'],
    ['Badge', '[data-prev="badge"]', 'backgroundColor', 'var(--accent)'],
    ['Message info', '[data-prev="msg-info"]', 'backgroundColor', 'var(--cy-50)'],
    ['InputText border', '[data-prev="input"]', 'borderTopColor', 'var(--ctl)'],
  ]
  for (const [id, sel, prop, expr] of cases) {
    const el = box.querySelector(sel)
    if (!el) { rows.push({ group: 'preview dt', id, theme, expected: expr, actual: 'not found', ok: false }); continue }
    const inside = probe(expr, box) // the variable as the container sees it: the draft
    const outside = probe(expr, document.body) // the saved theme
    const actual = parseColor(style(el, prop))
    rows.push({ group: 'preview dt', id: `${id} ${prop}`, theme, expected: `draft ${fmt(inside)} (saved theme: ${fmt(outside)})`, actual: fmt(actual), ok: sameColor(actual, inside) })
  }
  const control = box.querySelector('[data-prev="btn-control"]')
  if (control) {
    const inside = probe('var(--brand)', box)
    const outside = probe('var(--brand)', document.body)
    const actual = parseColor(style(control, 'backgroundColor'))
    rows.push({ group: 'preview dt', id: 'control Button WITHOUT dt backgroundColor', theme, expected: `saved theme ${fmt(outside)} (shows why dt is needed; draft is ${fmt(inside)})`, actual: fmt(actual), ok: sameColor(actual, outside), note: 'information: this row passes when the component ignores the draft' })
  }
  return rows
}

export { wait, fmt }
