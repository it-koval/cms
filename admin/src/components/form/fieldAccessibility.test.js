// @vitest-environment jsdom
// Every control of a field that takes focus carries the error and the help of its field (SPEC 4.5.4 A, 4.5.7): InputText and Textarea by fieldAria, the components whose attributes
// land on the wrong node (Select, DatePicker, ToggleSwitch, Listbox) by fieldPt.
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountField, resetOverlays, settle } from './fieldTestKit.js'
import TextField from './fields/TextField.vue'
import TextareaField from './fields/TextareaField.vue'
import NumberField from './fields/NumberField.vue'
import SelectField from './fields/SelectField.vue'
import ToggleField from './fields/ToggleField.vue'
import LinkField from './fields/LinkField.vue'
import RelationField from './fields/RelationField.vue'
import { fieldPt } from './fieldProps.js'

const mocks = vi.hoisted(() => ({ pages: vi.fn(), list: vi.fn(), app: { locale: 'ru' } }))
vi.mock('@/api/index.js', () => ({ api: { pages: { list: mocks.pages }, collections: { list: mocks.list } } }))
vi.mock('@/stores/app.js', () => ({ app: mocks.app }))
vi.mock('@/schema/collections.js', () => ({ getCollectionConfig: () => ({ titleField: 'title' }) }))

let m
beforeEach(() => {
  mocks.pages.mockResolvedValue([{ url: '/', title: 'Home', translated: true }])
  mocks.list.mockResolvedValue([{ id: 'one', title: 'One', translated: true }])
})
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })

const field = (extra = {}) => ({ k: 'title', label: 'Title', help: 'A useful hint', ...extra })
const CASES = [
  ['TextField', TextField, field(), 'input[type=text]'],
  ['TextField url', TextField, field({ inputType: 'url' }), 'input[type=url]'],
  ['TextField datetime-local', TextField, field({ inputType: 'datetime-local' }), 'input[type=datetime-local]'],
  ['TextField date (DatePicker)', TextField, field({ inputType: 'date' }), 'input[role=combobox]'],
  ['TextareaField', TextareaField, field(), 'textarea'],
  ['NumberField', NumberField, field(), 'input[type=number]'],
  ['SelectField', SelectField, field({ opts: [['a', 'Alpha'], ['b', 'Beta']] }), 'span[role=combobox]'],
  ['ToggleField', ToggleField, field(), 'input[role=switch]'],
  ['LinkField (the kind)', LinkField, field(), 'span[role=combobox]'],
  ['RelationField, one', RelationField, field({ t: 'relation', to: 'authors-a11y' }), 'span[role=combobox]'],
  ['RelationField, several', RelationField, field({ t: 'relation', to: 'authors-a11y-m', multi: true }), 'ul[role=listbox]'],
]

describe.each(CASES)('%s', (_name, Component, f, selector) => {
  it('connects the focused control with the error and the help of its field', async () => {
    const props = reactive({ field: f, path: 'title', error: 'Please enter a value' })
    m = await mountField(Component, props)
    const control = m.root.querySelector(selector)
    expect(control, selector).toBeTruthy()
    control.focus()
    expect(document.activeElement).toBe(control)
    expect(control.getAttribute('aria-invalid')).toBe('true')
    const texts = control.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id)?.textContent)
    expect(texts).toContain('A useful hint')
    expect(texts.some((x) => x && x.includes('Please enter a value'))).toBe(true)
    props.error = ''
    await settle()
    expect(control.hasAttribute('aria-invalid')).toBe(false)
    expect(control.getAttribute('aria-describedby')).toBe('f_title_h')
  })

  it('marks the control that takes focus for the form (data-focus-target) and says aria-required on it for a required field', async () => {
    m = await mountField(Component, reactive({ field: { ...f, req: true }, path: 'title' }))
    const control = m.root.querySelector(selector)
    expect(control.hasAttribute('data-focus-target')).toBe(true)
    expect(control.getAttribute('aria-required')).toBe('true')
    const star = m.root.querySelector('.lbl .req')
    expect(star.getAttribute('aria-hidden')).toBe('true')
    expect(star.textContent).toBe('*')
  })

  it('has no star and no aria-required when the field is not required', async () => {
    m = await mountField(Component, reactive({ field: f, path: 'title' }))
    expect(m.root.querySelector('.req')).toBeNull()
    expect(m.root.querySelector(selector).hasAttribute('aria-required')).toBe(false)
  })
})

it('a click on the label of a Select focuses its combobox (labelId, not inputId)', async () => {
  m = await mountField(SelectField, reactive({ field: field({ opts: [['a', 'Alpha']] }), path: 'title' }))
  const combo = m.root.querySelector('span[role=combobox]')
  expect(combo.id).toBe('f_title')
  expect(combo.getAttribute('aria-labelledby')).toBe('f_title_l')
  expect(document.activeElement).not.toBe(combo)
  m.root.querySelector('label[for=f_title]').click()
  expect(document.activeElement).toBe(combo)
})

it('the label of a text field is a real <label for> and names the input', async () => {
  m = await mountField(TextField, reactive({ field: field(), path: 'title' }))
  const label = m.root.querySelector('label[for=f_title]')
  expect(label.textContent).toBe('Title')
  expect(m.root.querySelector('#f_title').tagName).toBe('INPUT')
})

it('fieldPt: the four kinds and a refusal of an unknown one', () => {
  expect(fieldPt('select', 'f_x', 'h', '')).toEqual({ label: { 'aria-describedby': 'f_x_h', 'data-focus-target': '' } })
  expect(fieldPt('datepicker', 'f_x', '', 'e', true)).toEqual({ pcInputText: { root: { 'aria-describedby': 'f_x_e', 'aria-required': 'true', 'data-focus-target': '' } } })
  expect(fieldPt('switch', 'f_x', 'h', 'e').input['aria-describedby']).toBe('f_x_h f_x_e')
  expect(fieldPt('listbox', 'f_x', '', 'e').list['aria-invalid']).toBe('true')
  expect(fieldPt('listbox', 'f_x', '', '').list['aria-invalid']).toBeUndefined()
  expect(() => fieldPt('slider', 'f_x', '', '')).toThrow()
})
