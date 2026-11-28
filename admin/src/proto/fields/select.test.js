// @vitest-environment jsdom
// П4, Select (SPEC 4.5.2 №12, Д6, Р2) and the 4.5.5 change-event behaviour on re-selecting the same option.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { h, ref } from 'vue'
import Select from 'primevue/select'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { installMatchMedia } from './setup.js'

beforeAll(() => {
  installMatchMedia()
  // PrimeVue's isVisible() is `el.offsetParent !== null`; jsdom has no layout and always answers null.
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return this.parentNode } })
})
let mounted
afterEach(() => { mounted?.unmount(); mounted = null; document.body.innerHTML = '' })

const options = [
  { label: 'Not chosen', value: '' },
  { label: 'Alpha', value: 'a' },
  { label: 'Beta', value: 'b' },
  { label: 'Gone page', value: 'gone', disabled: true },
]
const props = { options, optionLabel: 'label', optionValue: 'value', optionDisabled: 'disabled' }
const labelEl = (el) => el.querySelector('[role=combobox]')

describe('Select <-> <label for> with labelId (not inputId)', () => {
  const view = (extra = {}) => ({
    render: () => [
      h('label', { for: 'f_x', id: 'f_x_l' }, 'Parent page'),
      h(Select, { ...props, labelId: 'f_x', ariaLabelledby: 'f_x_l', modelValue: 'a', ...extra }),
    ],
  })

  it('the label span takes the id and aria-labelledby points at the label', async () => {
    mounted = await mountProto(view())
    const c = labelEl(mounted.el)
    expect(c.id).toBe('f_x')
    expect(c.getAttribute('aria-labelledby')).toBe('f_x_l')
    expect(c.tagName).toBe('SPAN') // <label for> cannot natively focus a span
  })

  it('clicking <label for> focuses the combobox (PrimeVue binds a click listener on label[for=labelId])', async () => {
    mounted = await mountProto(view())
    const c = labelEl(mounted.el)
    expect(document.activeElement).not.toBe(c)
    mounted.el.querySelector('label').click()
    expect(document.activeElement).toBe(c)
  })

  it('with inputId instead of labelId the label click does nothing (listener looks for label[for=labelId])', async () => {
    mounted = await mountProto({
      render: () => [h('label', { for: 'f_x' }, 'Parent page'), h(Select, { ...props, inputId: 'f_x', modelValue: 'a' })],
    })
    mounted.el.querySelector('label').click()
    expect(document.activeElement).not.toBe(labelEl(mounted.el))
  })

  it('caveat: the listener is bound once in mounted(); a label that appears later is not wired', async () => {
    const show = ref(false)
    mounted = await mountProto({
      render: () => [show.value ? h('label', { for: 'f_x' }, 'Late') : null, h(Select, { ...props, labelId: 'f_x', modelValue: 'a' })],
    })
    show.value = true
    await flushPromises()
    mounted.el.querySelector('label').click()
    expect(document.activeElement).not.toBe(labelEl(mounted.el))
  })
})

describe('Select value display', () => {
  // FINDING (contradicts SPEC Р2 / 4.5.2 №10 "option value '' shows its own label"): BaseEditableHolder's immediate watcher on
  // $formDefaultValue (= findNonEmpty(d_value, ...), and '' is "empty") resets d_value to undefined whenever the model is ''.
  it('FINDING: initial modelValue "" does NOT show the "" option label (d_value is reset to undefined); placeholder or blank instead', async () => {
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: '', placeholder: 'Pick one' }) })
    expect(labelEl(mounted.el).textContent.trim()).toBe('Pick one')
    expect(labelEl(mounted.el).classList.contains('p-placeholder')).toBe(true)
    mounted.unmount()
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: '' }) })
    expect(labelEl(mounted.el).textContent.trim()).toBe('') // &nbsp; (p-select-label-empty)
  })

  it('FINDING: going from "a" to "" (parent changes the prop) also blanks the label', async () => {
    const v = ref('a')
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: v.value }) })
    expect(labelEl(mounted.el).textContent.trim()).toBe('Alpha')
    v.value = ''
    await flushPromises()
    expect(labelEl(mounted.el).textContent.trim()).toBe('')
  })

  it('FINDING: the "" option is never marked aria-selected in the overlay', async () => {
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: '' }) })
    mounted.el.querySelector('.p-select').click()
    await flushPromises()
    const li = [...document.querySelectorAll('li.p-select-option')].find((n) => n.textContent.includes('Not chosen'))
    expect(li.getAttribute('aria-selected')).toBe('false')
  })

  it('WORKAROUND A: #value slot reading OUR model (not the slot `value`, which is undefined) shows the "" option label', async () => {
    const label = (v) => options.find((o) => o.value === v)?.label
    for (const initial of ['', 'a']) {
      const v = ref(initial)
      mounted = await mountProto({
        render: () => h(Select, { ...props, modelValue: v.value }, { value: ({ placeholder }) => label(v.value) ?? placeholder ?? '\u00a0' }),
      })
      expect(labelEl(mounted.el).textContent.trim()).toBe(label(initial))
      v.value = initial === '' ? 'b' : ''
      await flushPromises()
      expect(labelEl(mounted.el).textContent.trim()).toBe(label(v.value))
      mounted.unmount()
    }
    mounted = null
  })

  it('WORKAROUND A caveat: the slot `value` argument is undefined for "" (so it must not be used)', async () => {
    let seen = 'unset'
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: '' }, { value: ({ value }) => { seen = value; return 'x' } }) })
    expect(seen).toBeUndefined()
  })

  it('WORKAROUND B: a non-empty sentinel for "none" (adapter "" <-> NONE) works natively: label and aria-selected', async () => {
    const NONE = '__none__'
    const opt = options.map((o) => (o.value === '' ? { ...o, value: NONE } : o))
    mounted = await mountProto({ render: () => h(Select, { ...props, options: opt, modelValue: NONE, placeholder: 'Pick one' }) })
    expect(labelEl(mounted.el).textContent.trim()).toBe('Not chosen')
    expect(labelEl(mounted.el).classList.contains('p-placeholder')).toBe(false)
    mounted.el.querySelector('.p-select').click()
    await flushPromises()
    const li = [...document.querySelectorAll('li.p-select-option')].find((n) => n.textContent.includes('Not chosen'))
    expect(li.getAttribute('aria-selected')).toBe('true')
  })

  it('without the option the same "" shows the placeholder (the explicit option is still needed for the choice itself)', async () => {
    mounted = await mountProto({ render: () => h(Select, { options: options.slice(1), optionLabel: 'label', optionValue: 'value', modelValue: '', placeholder: 'Pick one' }) })
    expect(labelEl(mounted.el).textContent.trim()).toBe('Pick one')
  })

  it('selecting the "" option emits update:modelValue with "" (not null/undefined)', async () => {
    const got = []
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: 'a', 'onUpdate:modelValue': (v) => got.push(v) }) })
    mounted.el.querySelector('.p-select').click()
    await flushPromises()
    const li = [...document.querySelectorAll('li.p-select-option')].find((n) => n.textContent.includes('Not chosen'))
    li.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(got).toEqual([''])
  })

  it('a selected disabled option is NOT shown by the default label, but #value finds it in the full list', async () => {
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: 'gone', placeholder: 'Pick one' }) })
    expect(labelEl(mounted.el).textContent.trim()).toBe('Pick one') // PrimeVue drops the disabled option from the label
    mounted.unmount()
    const slotted = {
      render: () => h(Select, { ...props, modelValue: 'gone', placeholder: 'Pick one' }, {
        value: ({ value, placeholder }) => options.find((o) => o.value === value)?.label ?? placeholder,
      }),
    }
    mounted = await mountProto(slotted)
    expect(labelEl(mounted.el).textContent.trim()).toBe('Gone page')
  })

  it('#value slot also covers a value missing from the options (deleted record) with a fallback text', async () => {
    mounted = await mountProto({
      render: () => h(Select, { ...props, modelValue: 'zzz' }, { value: ({ value }) => options.find((o) => o.value === value)?.label ?? `(deleted) ${value}` }),
    })
    expect(labelEl(mounted.el).textContent.trim()).toBe('(deleted) zzz')
  })

  it('default accessible name: span gets aria-label = selected label unless ariaLabel is given; aria-labelledby wins in the name algorithm', async () => {
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: 'a', ariaLabelledby: 'x_l' }) })
    const c = labelEl(mounted.el)
    expect(c.getAttribute('aria-label')).toBe('Alpha')
    expect(c.getAttribute('aria-labelledby')).toBe('x_l')
  })
})

describe('Select change/update events in 4.5.5', () => {
  async function open(el) {
    el.querySelector('.p-select').click()
    await flushPromises()
  }
  const pick = (text) => [...document.querySelectorAll('li.p-select-option')].find((n) => n.textContent.includes(text)).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))

  it('re-selecting the SAME option emits change and update:modelValue again (no equality guard)', async () => {
    const change = []
    const upd = []
    const model = ref('a') // the parent keeps v-model, so the prop does not change on the second pick
    mounted = await mountProto({
      render: () => h(Select, { ...props, modelValue: model.value, onChange: (e) => change.push(e.value), 'onUpdate:modelValue': (v) => { upd.push(v); model.value = v } }),
    })
    await open(mounted.el)
    pick('Beta')
    await flushPromises()
    expect(model.value).toBe('b')
    await open(mounted.el)
    pick('Beta') // same option again
    await flushPromises()
    expect(change).toEqual(['b', 'b'])
    expect(upd).toEqual(['b', 'b'])
  })

  it('picking the already-selected option from the initial value also emits (nothing changed, still an event)', async () => {
    const change = []
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: 'a', onChange: (e) => change.push(e.value) }) })
    await open(mounted.el)
    pick('Alpha')
    expect(change).toEqual(['a'])
  })

  it('disabled option: marked aria-disabled/data-p-disabled; the mousedown handler has NO JS guard (protection is theme CSS pointer-events)', async () => {
    const change = []
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: 'a', onChange: (e) => change.push(e.value) }) })
    await open(mounted.el)
    const li = [...document.querySelectorAll('li.p-select-option')].find((n) => n.textContent.includes('Gone page'))
    expect(li.getAttribute('aria-disabled')).toBe('true')
    expect(li.getAttribute('data-p-disabled')).toBe('true')
    pick('Gone page') // synthetic event bypasses CSS
    expect(change).toEqual(['gone'])
  })

  it('rollback (SPEC 4.1 №5): parent refusing without changing the prop leaves the picked value on screen', async () => {
    mounted = await mountProto({ render: () => h(Select, { ...props, modelValue: 'a', 'onUpdate:modelValue': () => { /* parent refuses: prop stays 'a' */ } }) })
    await open(mounted.el)
    pick('Beta')
    await flushPromises()
    expect(labelEl(mounted.el).textContent.trim()).toBe('Beta') // the rejected choice is still displayed: the local model pattern of 4.1 is required
  })
})
