// @vitest-environment jsdom
// P7, SPEC 3.1: the size variables for each window kind (media blocks evaluated by a small evaluator), the rules as the SPEC writes them, and the root selectors on real DOM.
// Pixel heights come from layout: the live panel on #/__proto/theme measures them in a browser (browserChecks.checkSizes).
import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import AutoComplete from 'primevue/autocomplete'
import Button from 'primevue/button'
import CascadeSelect from 'primevue/cascadeselect'
import Checkbox from 'primevue/checkbox'
import DatePicker from 'primevue/datepicker'
import InputNumber from 'primevue/inputnumber'
import InputOtp from 'primevue/inputotp'
import InputText from 'primevue/inputtext'
import MultiSelect from 'primevue/multiselect'
import Password from 'primevue/password'
import RadioButton from 'primevue/radiobutton'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import TreeSelect from 'primevue/treeselect'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import './matchMedia.js'
import { customProp, parseCss } from './cssResolve.js'
import { PROTO_CSS } from './protoCss.js'
import { rootCss, siteVars } from './siteTheme.js'
import './testSite.js'

const rules = parseCss(PROTO_CSS)
const site = siteVars({ brand: '#0B5D80' })

/** Evaluates the @media conditions of SPEC 3.1 (min-width, max-width, pointer; "and" and ","). */
function mediaMatches(query, env) {
  return query.split(',').some((part) => part.split(/\s+and\s+/).every((cond) => {
    const m = /\(\s*(min-width|max-width|pointer)\s*:\s*([\w.]+?)(px)?\s*\)/.exec(cond.trim())
    if (!m) throw new Error(`unsupported media condition: ${cond}`)
    if (m[1] === 'pointer') return env.pointer === m[2]
    return m[1] === 'min-width' ? env.width >= +m[2] : env.width <= +m[2]
  }))
}

// the variables of tokens.css first, then the block and the media blocks of protoCss.js: the order of the real cascade
const rootRules = [...parseCss(rootCss(site)), ...rules.filter((r) => r.selector === ':root')]
const valueIn = (env, name) => customProp(document.documentElement, name, { rules: rootRules, media: (q) => mediaMatches(q, env) })

// the SPEC's own sentences, written the other way round: buttons are 44 px at (max-width:767px),(max-width:1199px) and (pointer:coarse); fields at (max-width:767px)
const specButton = (e) => (e.width <= 767 || (e.width <= 1199 && e.pointer === 'coarse') ? 44 : 34)
const specButtonSm = (e) => (specButton(e) === 44 ? 44 : 28)
const specField = (e) => (e.width <= 767 ? 44 : 36)

const ENVS = [
  { name: 'phone 375, touch', width: 375, pointer: 'coarse' },
  { name: 'phone 320, touch', width: 320, pointer: 'coarse' },
  { name: 'narrow desktop window 700, mouse', width: 700, pointer: 'fine' },
  { name: '767, mouse', width: 767, pointer: 'fine' },
  { name: '768, mouse', width: 768, pointer: 'fine' },
  { name: 'tablet 820, touch', width: 820, pointer: 'coarse' },
  { name: 'tablet 1024, touch', width: 1024, pointer: 'coarse' },
  { name: '1199, touch', width: 1199, pointer: 'coarse' },
  { name: '1199, mouse', width: 1199, pointer: 'fine' },
  { name: '1200, touch', width: 1200, pointer: 'coarse' },
  { name: 'laptop 1280, mouse', width: 1280, pointer: 'fine' },
]

describe('size variables per window kind (44 / 34 / 28 / 36 px and 16 px)', () => {
  it.each(ENVS)('$name', (env) => {
    expect(valueIn(env, '--itk-btn-h')).toBe(`${specButton(env)}px`)
    expect(valueIn(env, '--itk-btn-sm-h')).toBe(`${specButtonSm(env)}px`)
    expect(valueIn(env, '--itk-field-h')).toBe(`${specField(env)}px`)
    const fs = valueIn(env, '--itk-field-fs')
    expect(fs).toBe(env.width <= 767 ? '16px' : '.9375rem')
  })

  it('the four headline figures', () => {
    const phone = ENVS[0]
    const desktop = ENVS[10]
    expect([valueIn(phone, '--itk-btn-h'), valueIn(phone, '--itk-btn-sm-h'), valueIn(phone, '--itk-field-h')]).toEqual(['44px', '44px', '44px'])
    expect([valueIn(desktop, '--itk-btn-h'), valueIn(desktop, '--itk-btn-sm-h'), valueIn(desktop, '--itk-field-h')]).toEqual(['34px', '28px', '36px'])
    expect(valueIn(phone, '--itk-field-fs')).toBe('16px')
  })

  it('FINDING: a touch tablet (768..1199) gets 44 px buttons but 36 px fields at 15 px: iOS Safari zooms into a field under 16 px at any width', () => {
    const tablet = ENVS[6]
    expect(valueIn(tablet, '--itk-btn-h')).toBe('44px')
    expect(valueIn(tablet, '--itk-field-h')).toBe('36px')
    expect(valueIn(tablet, '--itk-field-fs')).toBe('.9375rem') // 15px < 16px
  })
})

describe('the rules are the ones of SPEC 3.1', () => {
  const decls = (selector) => rules.find((r) => r.selector === `:root ${selector}` && !r.media)?.decls
  it('buttons', () => {
    expect(decls('.p-button')).toEqual({ 'min-height': 'var(--itk-btn-h)', 'font-size': 'var(--itk-btn-fs)' })
    expect(decls('.p-button.p-button-sm')).toEqual({ 'min-height': 'var(--itk-btn-sm-h)', 'font-size': 'var(--itk-btn-sm-fs)' })
    expect(decls('.p-button-icon-only')).toEqual({ width: 'var(--itk-btn-h)' })
    expect(decls('.p-button-icon-only.p-button-sm')).toEqual({ width: 'var(--itk-btn-sm-h)' })
  })
  it('fields', () => {
    const selector = ['.p-inputtext', '.p-select', '.p-multiselect', '.p-datepicker-input', '.p-password-input', '.p-autocomplete-input'].map((s) => `:root ${s}`).join(',')
    expect(rules.find((r) => r.selector === selector).decls).toEqual({ 'min-height': 'var(--itk-field-h)', 'font-size': 'var(--itk-field-fs)' })
    expect(decls('.p-textarea')).toEqual({ 'font-size': 'var(--itk-field-fs)' })
  })
})

describe('root selectors on the real DOM', () => {
  let mounted
  afterEach(() => { mounted?.unmount(); mounted = null })

  const FIELD_SELECTORS = '.p-inputtext,.p-select,.p-multiselect,.p-datepicker-input,.p-password-input,.p-autocomplete-input'
  const mountBoth = async (vnode) => {
    mounted = await mountProto({ render: () => h('div', vnode) })
    await flushPromises()
    return mounted.el
  }

  it('Button: .p-button on the button itself; .p-button-sm; icon-only has .p-button-icon-only on the same element', async () => {
    const el = await mountBoth([h(Button, { label: 'a' }), h(Button, { label: 'b', size: 'small' }), h(Button, { icon: 'pi pi-plus', 'aria-label': 'c' }), h(Button, { icon: 'pi pi-plus', 'aria-label': 'd', size: 'small' })])
    const [a, b, c, d] = el.querySelectorAll('button')
    expect(a.matches('.p-button:not(.p-button-sm):not(.p-button-icon-only)')).toBe(true)
    expect(b.matches('.p-button.p-button-sm:not(.p-button-icon-only)')).toBe(true)
    expect(c.matches('.p-button.p-button-icon-only:not(.p-button-sm)')).toBe(true)
    expect(d.matches('.p-button.p-button-icon-only.p-button-sm')).toBe(true)
  })

  it('field roots: the class of the element the user sees as the field is in the SPEC list', async () => {
    const el = await mountBoth([
      h(InputText, { id: 'f-input' }), h(Textarea, { id: 'f-area' }), h(Select, { id: 'f-select', options: ['a'] }), h(MultiSelect, { id: 'f-multi', options: ['a'] }),
      h(DatePicker, { inputId: 'f-date' }), h(Password, { inputId: 'f-pass' }), h(AutoComplete, { inputId: 'f-auto' }),
    ])
    expect(el.querySelector('#f-input').matches(FIELD_SELECTORS)).toBe(true)
    expect(el.querySelector('#f-area').matches('.p-textarea')).toBe(true)
    expect(el.querySelector('#f-select').matches('.p-select')).toBe(true)
    expect(el.querySelector('#f-multi').matches('.p-multiselect')).toBe(true)
    expect(el.querySelector('#f-date').matches('.p-datepicker-input')).toBe(true)
    expect(el.querySelector('#f-pass').matches('.p-password-input')).toBe(true)
    expect(el.querySelector('#f-auto').matches('.p-autocomplete-input')).toBe(true)
  })

  it('fields that are covered through .p-inputtext, and the ones the SPEC list misses (TreeSelect, CascadeSelect)', async () => {
    const el = await mountBoth([
      h(InputNumber, { inputId: 'n-num' }), h(InputOtp, { length: 2 }), h(TreeSelect, { id: 'n-tree', options: [] }), h(CascadeSelect, { id: 'n-casc', options: [] }),
    ])
    expect(el.querySelector('#n-num').matches(FIELD_SELECTORS)).toBe(true) // .p-inputnumber-input also has .p-inputtext
    expect(el.querySelector('input.p-inputotp-input').matches(FIELD_SELECTORS)).toBe(true)
    expect(el.querySelector('#n-tree').matches(FIELD_SELECTORS)).toBe(false)
    expect(el.querySelector('#n-tree').matches('.p-treeselect')).toBe(true)
    expect(el.querySelector('#n-casc').matches(FIELD_SELECTORS)).toBe(false)
    expect(el.querySelector('#n-casc').matches('.p-cascadeselect')).toBe(true)
  })

  it('check controls have their own roots (the 44x44 touch area is a rule of Э1, not of the field rule)', async () => {
    const el = await mountBoth([h(Checkbox, { binary: true, inputId: 'c1' }), h(RadioButton, { inputId: 'r1', value: 1 }), h(ToggleSwitch, { inputId: 's1' })])
    expect(el.querySelector('.p-checkbox')).toBeTruthy()
    expect(el.querySelector('.p-radiobutton')).toBeTruthy()
    expect(el.querySelector('.p-toggleswitch')).toBeTruthy()
    expect(el.querySelector('.p-checkbox').matches(FIELD_SELECTORS)).toBe(false)
  })
})
