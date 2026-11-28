// @vitest-environment jsdom
// П4: where id, name, aria-invalid, aria-describedby, aria-label, aria-labelledby, autocomplete end up in the REAL DOM of
// PrimeVue 4.5.5, and that fieldBind() (fieldPt.js draft) puts them all on the element that takes focus.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { h } from 'vue'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Select from 'primevue/select'
import MultiSelect from 'primevue/multiselect'
import Listbox from 'primevue/listbox'
import AutoComplete from 'primevue/autocomplete'
import DatePicker from 'primevue/datepicker'
import Checkbox from 'primevue/checkbox'
import ToggleSwitch from 'primevue/toggleswitch'
import RadioButton from 'primevue/radiobutton'
import Slider from 'primevue/slider'
import ColorPicker from 'primevue/colorpicker'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { fieldBind } from './fieldPt.js'
import { installMatchMedia } from './setup.js'

beforeAll(() => installMatchMedia())
let mounted
afterEach(() => { mounted?.unmount(); mounted = null })

const opts = [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]
const sel = { options: opts, optionLabel: 'label', optionValue: 'value' }

// kind -> [component, extra props, selector of the focus target inside the root, wants autocomplete, has name]
const kinds = {
  inputtext: [InputText, {}, ':scope', true, true],
  password: [Password, { feedback: false }, 'input', true, true],
  select: [Select, sel, '.p-select-label', false, true],
  multiselect: [MultiSelect, sel, 'input[role=combobox]', false, false],
  listbox: [Listbox, sel, 'ul[role=listbox]', false, false],
  autocomplete: [AutoComplete, { suggestions: [] }, 'input', true, true],
  datepicker: [DatePicker, {}, 'input', true, true],
  checkbox: [Checkbox, { binary: true }, 'input', false, true],
  toggleswitch: [ToggleSwitch, {}, 'input', false, false],
  radiobutton: [RadioButton, { value: 1 }, 'input', false, true],
  slider: [Slider, {}, 'span[role=slider]', false, false],
  colorpicker: [ColorPicker, {}, 'input', false, false],
}

async function mountField(kind, bind) {
  const [Comp, extra] = kinds[kind]
  mounted = await mountProto({ render: () => h(Comp, { ...extra, ...bind }) })
  await flushPromises()
  return mounted.el
}
const focusOf = (kind, el) => {
  const root = el.firstElementChild
  const s = kinds[kind][2]
  return s === ':scope' ? root : root.querySelector(s)
}

describe('fieldBind(): all attributes land on the focus target', () => {
  const base = { id: 'f_x', name: 'nm', invalid: true, describedby: 'f_x_h f_x_e', label: 'LBL', autocomplete: 'off' }
  it.each(Object.keys(kinds))('%s', async (kind) => {
    const el = await mountField(kind, fieldBind(kind, base))
    const f = focusOf(kind, el)
    expect(f, 'focus target exists').toBeTruthy()
    expect(f.id).toBe('f_x')
    expect(document.querySelectorAll('#f_x').length).toBe(1)
    expect(f.getAttribute('aria-describedby')).toBe('f_x_h f_x_e')
    if (kind !== 'slider') expect(f.getAttribute('aria-invalid')).toBe('true')
    else expect(f.getAttribute('aria-invalid')).toBe('true') // through pt.handle: Slider has no invalid prop
    const labelled = f.getAttribute('aria-label') === 'LBL'
    expect(labelled, 'aria-label on focus target').toBe(true)
    if (kinds[kind][3]) expect(f.getAttribute('autocomplete')).toBe('off')
    if (kinds[kind][4]) expect(f.getAttribute('name')).toBe('nm')
  })

  it.each(Object.keys(kinds))('%s: aria-labelledby (the <id>_l pair) lands on the focus target', async (kind) => {
    const el = await mountField(kind, fieldBind(kind, { id: 'f_x', labelledby: 'f_x_l' }))
    expect(focusOf(kind, el).getAttribute('aria-labelledby')).toBe('f_x_l')
  })

  it('invalid=false leaves no aria-invalid anywhere', async () => {
    const el = await mountField('select', fieldBind('select', { id: 'f_x', invalid: false }))
    expect(el.querySelector('[aria-invalid]')).toBeNull()
  })
})

describe('Listbox caveat (review: it was only a comment in fieldPt.js)', () => {
  it('with `filter` the list has our id, but anything that points at the old <$id>_list (aria-owns) points at nothing', async () => {
    const el = await mountField('listbox', { ...fieldBind('listbox', { id: 'f_lb', label: 'LBL' }), filter: true })
    const list = el.querySelector('ul[role=listbox]')
    expect(list.id).toBe('f_lb')
    const owners = [...el.querySelectorAll('[aria-owns]')]
    const dangling = owners.filter((n) => !document.getElementById(n.getAttribute('aria-owns')))
    expect(dangling.length).toBeGreaterThan(0) // the caveat: when this turns false in a newer PrimeVue the note in fieldPt.js can go
  })
})

describe('naive fallthrough (what NOT to rely on): where plain attributes go', () => {
  const naive = { id: 'f_x', name: 'nm', 'aria-describedby': 'f_x_h', 'aria-label': 'LBL', autocomplete: 'off', invalid: true }
  const where = (el, attr) => [...el.querySelectorAll('*')].filter((n) => n.hasAttribute(attr)).map((n) => n.tagName.toLowerCase() + (n.getAttribute('role') ? `[${n.getAttribute('role')}]` : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : ''))

  it('InputText: all on the <input> (root = input)', async () => {
    const el = await mountField('inputtext', naive)
    expect(where(el, 'aria-describedby')).toEqual(['input.p-inputtext'])
  })
  it('Password: id, aria-describedby, autocomplete fall on the root <div>, not the input', async () => {
    const el = await mountField('password', { ...naive, feedback: false })
    expect(where(el, 'aria-describedby')).toEqual(['div.p-password'])
    expect(el.firstElementChild.id).toBe('f_x')
    expect(el.querySelector('input').id).not.toBe('f_x')
    expect(where(el, 'autocomplete')).toEqual(['div.p-password'])
  })
  it('Select: id and aria-describedby fall on the root, not span[role=combobox]', async () => {
    const el = await mountField('select', { ...naive, ...sel })
    expect(where(el, 'aria-describedby')).toEqual(['div.p-select'])
    expect(el.querySelector('[role=combobox]').id).not.toBe('f_x')
  })
  it('MultiSelect, Listbox, Checkbox, ToggleSwitch, RadioButton, Slider: aria-describedby falls on the root', async () => {
    for (const kind of ['multiselect', 'listbox', 'checkbox', 'toggleswitch', 'radiobutton', 'slider']) {
      const el = await mountField(kind, { ...naive, ...(kind === 'checkbox' ? {} : {}) })
      const w = where(el, 'aria-describedby')
      expect(w.length, kind).toBe(1)
      expect(w[0].startsWith('div.p-') || w[0].startsWith('span.p-'), kind).toBe(true)
      expect(focusOf(kind, el).hasAttribute('aria-describedby'), kind + ' focus target has none').toBe(false)
      mounted.unmount()
    }
    mounted = null
  })
  it('ColorPicker: aria-label falls on the root div; the preview <input> has none', async () => {
    const el = await mountField('colorpicker', naive)
    expect(el.firstElementChild.getAttribute('aria-label')).toBe('LBL')
    expect(el.querySelector('input').hasAttribute('aria-label')).toBe(false)
  })
})

describe('InputText type=number (NumberField contract is "" or Number: the adapter is ours)', () => {
  it('renders <input type=number>, update:modelValue carries a STRING, empty is ""', async () => {
    const got = []
    mounted = await mountProto({ render: () => h(InputText, { type: 'number', id: 'n', min: 0, max: 10, step: 1, inputmode: 'numeric', 'onUpdate:modelValue': (v) => got.push(v) }) })
    const i = mounted.el.querySelector('input')
    expect(i.type).toBe('number')
    expect([i.min, i.max, i.step, i.getAttribute('inputmode')]).toEqual(['0', '10', '1', 'numeric'])
    i.value = '5'; i.dispatchEvent(new Event('input', { bubbles: true }))
    i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }))
    expect(got).toEqual(['5', ''])
    expect(got.map((v) => (v === '' ? '' : Number(v)))).toEqual([5, ''])
  })
})
