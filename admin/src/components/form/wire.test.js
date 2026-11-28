// @vitest-environment jsdom
// Wire test (SPEC Э3: the values the forms send do not change by a byte). Every scenario below is driven through the PrimeVue fields and must send exactly
// what the native fields of commit 460cc11 sent for the same steps; those values were recorded then and live in wireGolden.json.
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GOLDEN from './wireGolden.json'
import { mountField, pickOption, resetOverlays, settle, typeInto } from './fieldTestKit.js'
import { t } from '@/i18n/index.js'
import TextField from './fields/TextField.vue'
import NumberField from './fields/NumberField.vue'
import ToggleField from './fields/ToggleField.vue'
import SelectField from './fields/SelectField.vue'
import LinkField from './fields/LinkField.vue'
import RelationField from './fields/RelationField.vue'
import ImageField from './fields/ImageField.vue'
import PhotosField from './fields/PhotosField.vue'
import RepeaterField from './fields/RepeaterField.vue'

const mocks = vi.hoisted(() => ({ pages: vi.fn(), list: vi.fn(), app: { locale: 'kk' } }))
vi.mock('@/api/index.js', () => ({ api: { pages: { list: mocks.pages }, collections: { list: mocks.list } } }))
vi.mock('@/stores/app.js', () => ({ app: mocks.app }))
vi.mock('@/schema/collections.js', () => ({ getCollectionConfig: () => ({ titleField: 'title' }) }))
vi.mock('./MediaPickerDialog.vue', () => ({ default: { render: () => null } }))

// The fixtures of the wire test (this file): what a person does in a field and the field is expected to send to the server (SPEC Э3: «значения не меняются ни на байт»).
// Each scenario: a field, the model it starts from and the steps. A step is [kind, ...args]; the driver of the test turns it into events of the controls.
// The expected values were RECORDED from the native implementation of the fields (the `<input>`, `<select>`, `<textarea>` of commit 460cc11, before PrimeVue), by driving it with these same steps.
// A label that starts with «forms.» is a key of the catalogue (the test turns it into the text of the interface). Steps: type(text) | toggle(on) | select(value, label) | kind(value, label) | page(value, label) | url(text) | multi(id, label) | alt(text) | altAt(i, text) | crop(value, label)
//        | down(i) | remove(i) | open(i) | title(text)
const SCENARIOS = [
  { id: 'text', comp: 'TextField', field: { k: 'f', label: 'F' }, model: 'abc', steps: [['type', 'x'], ['type', ''], ['type', '  spaces  '], ['type', 'Привет, мир <b>&amp;</b>'], ['type', 'line1\nline2']] },
  { id: 'url', comp: 'TextField', field: { k: 'f', label: 'F', inputType: 'url' }, model: '', steps: [['type', 'https://example.com/a?b=1&c=%20d#e'], ['type', 'not a url'], ['type', '']] },
  { id: 'tel', comp: 'TextField', field: { k: 'f', label: 'F', inputType: 'tel' }, model: '', steps: [['type', '+7 (999) 123-45-67'], ['type', '']] },
  { id: 'datetime', comp: 'TextField', field: { k: 'f', label: 'F', inputType: 'datetime-local' }, model: '2026-11-26T23:59:30', steps: [['type', '2026-11-27T08:05'], ['type', '2026-11-27T08:05:09'], ['type', '2026-12-31T23:59:59'], ['type', '']] },
  { id: 'date', comp: 'TextField', field: { k: 'f', label: 'F', inputType: 'date' }, model: '2026-11-26', steps: [['type', '2026-03-29'], ['type', '2028-02-29'], ['type', '2026-12-31'], ['type', '2026-01-01'], ['type', '']] },
  { id: 'number', comp: 'NumberField', field: { k: 'f', label: 'F' }, model: '', steps: [['type', '0'], ['type', '-3'], ['type', '1.5'], ['type', '0.123456789012'], ['type', '1e3'], ['type', '007'], ['type', '']] },
  { id: 'number-zero', comp: 'NumberField', field: { k: 'f', label: 'F' }, model: 0, steps: [['type', '12'], ['type', '']] },
  { id: 'toggle', comp: 'ToggleField', field: { k: 'f', label: 'F' }, model: false, steps: [['toggle', true], ['toggle', false], ['toggle', true]] },
  { id: 'select', comp: 'SelectField', field: { k: 'f', label: 'F', opts: [['a', 'Alpha'], ['b', 'Beta'], ['', 'None'], ['10', 'Ten']] }, model: 'a', steps: [['select', 'b', 'Beta'], ['select', '', 'None'], ['select', '10', 'Ten'], ['select', 'a', 'Alpha']] },
  { id: 'link', comp: 'LinkField', field: { k: 'f', label: 'F' }, model: { kind: 'page', page: '/about', url: 'https://keep.example' }, steps: [['kind', 'url', 'forms.link_kind_url'], ['url', 'https://x.example/?q=1'], ['kind', 'modal', 'forms.link_kind_modal'], ['kind', 'page', 'forms.link_kind_page'], ['page', '/', 'Home']] },
  { id: 'relation-one', comp: 'RelationField', field: { k: 'f', label: 'F', t: 'relation', to: 'wire-one' }, model: 'two', steps: [['select', '', 'forms.relation_none'], ['select', 'one', 'Қазақша']] },
  { id: 'relation-many', comp: 'RelationField', field: { k: 'f', label: 'F', t: 'relation', to: 'wire-many', multi: true }, model: ['two', 'gone'], steps: [['multi', 'two', 'Русский автор'], ['multi', 'one', 'Қазақша'], ['multi', 'gone', 'forms.relation_gone'], ['multi', 'one', 'Қазақша']] },
  { id: 'image', comp: 'ImageField', field: { k: 'f', label: 'F' }, model: { src: '/uploads/a.jpg', alt: 'Cat' }, steps: [['alt', 'A black cat'], ['crop', '16:9', '16:9'], ['crop', '', 'none'], ['alt', '']] },
  { id: 'photos', comp: 'PhotosField', field: { k: 'f', label: 'F' }, model: ['/a.jpg', { src: '/b.jpg', alt: 'Б', caption: 'Keep' }, '/c.jpg'], steps: [['altAt', 0, 'А'], ['down', 0], ['down', 1], ['remove', 0], ['altAt', 0, '']] },
  { id: 'repeater', comp: 'RepeaterField', field: { k: 'f', label: 'F', t: 'repeater', sub: [{ k: 'title', t: 'text', label: 'Title' }, { k: 'on', t: 'toggle', label: 'On' }] }, model: [{ _id: 'p1', title: 'One', on: true }, { _id: 'p2', title: 'Two', on: false }, { _id: 'p3', title: 'Three', on: false }], steps: [['open', 1], ['title', 'Two!'], ['down', 0], ['down', 2], ['remove', 1]] },
]

const COMPONENTS = { TextField, NumberField, ToggleField, SelectField, LinkField, RelationField, ImageField, PhotosField, RepeaterField }
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true }))
const lbl = (x) => (typeof x === 'string' && /^forms\./.test(x) ? t(x) : x)

async function step(root, s, sc) {
  const [kind, a, b0] = s
  const b = lbl(b0)
  const combos = () => [...root.querySelectorAll('span[role=combobox]')]
  if (kind === 'type') return typeInto(root.querySelector('input:not([type=checkbox]):not([role=switch])'), a)
  if (kind === 'toggle') { const sw = root.querySelector('input[role=switch]'); if ((sw.getAttribute('aria-checked') === 'true') !== a) { sw.click(); await settle() } return }
  if (kind === 'select') return pickOption(combos()[0], b)
  if (kind === 'kind') return pickOption(combos()[0], b)
  if (kind === 'page') return pickOption(combos()[1], b)
  if (kind === 'url') return typeInto(root.querySelector('input[type=url]'), a)
  if (kind === 'multi') { [...root.querySelectorAll('li[role=option]')].find((l) => l.textContent.includes(b)).click(); return settle() }
  if (kind === 'alt') return typeInto(root.querySelector('input[type=text]'), a)
  if (kind === 'altAt') return typeInto(root.querySelectorAll('input[type=text]')[a], b)
  if (kind === 'crop') return pickOption(combos()[0], b === 'none' ? t('forms.image_crop_none') : t('forms.image_crop', { ratio: b }))
  if (kind === 'down') { const h = root.querySelectorAll('[data-sort-handle]')[a]; h.focus(); key(h, 'ArrowDown'); return settle() }
  if (kind === 'remove') { const label = sc.comp === 'PhotosField' ? t('forms.photos_remove') : t('forms.delete'); root.querySelectorAll(`button[aria-label="${label}"]`)[a].click(); return settle() }
  if (kind === 'open') { root.querySelectorAll('button.p-accordionheader')[a].click(); return settle() }
  if (kind === 'title') return typeInto(root.querySelector('input[type=text]'), a)
  throw new Error(kind)
}

let m
beforeEach(() => {
  mocks.pages.mockResolvedValue([{ url: '/', title: 'Home', translated: true }, { url: '/about', title: 'About', translated: true }])
  mocks.list.mockResolvedValue([{ id: 'one', title: 'Қазақша', translated: true }, { id: 'two', title: 'Русский автор', translated: false }])
})
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })

async function run(sc) {
  const emitted = []
  const props = reactive({ field: sc.field, path: 'f', modelValue: JSON.parse(JSON.stringify(sc.model)), 'onUpdate:modelValue': (v) => { emitted.push(JSON.parse(JSON.stringify(v ?? null))); props.modelValue = v } })
  m = await mountField(COMPONENTS[sc.comp], props)
  await settle(); await settle()
  const out = []
  for (const s of sc.steps) {
    const before = emitted.length
    await step(m.root, s, sc)
    out.push(emitted.length > before ? emitted[emitted.length - 1] : '(nothing)')
  }
  return { out, final: JSON.parse(JSON.stringify(props.modelValue)) }
}

describe('what the fields send, as the native fields sent it', () => {
  it('has a recorded answer for every scenario', () => {
    expect(Object.keys(GOLDEN).sort()).toEqual(SCENARIOS.map((s) => s.id).sort())
  })
  it.each(SCENARIOS.map((sc) => [sc.id, sc]))('%s', async (id, sc) => {
    const got = await run(sc)
    expect(got.out).toEqual(GOLDEN[id].out)
    expect(got.final).toEqual(GOLDEN[id].final)
  })
  it('the values keep their types: 0 stays a number, \'\' an empty string, false a boolean, a fraction of 12 digits a number', () => {
    expect(GOLDEN.number.out).toEqual([0, -3, 1.5, 0.123456789012, 1000, 7, ''])
    expect(GOLDEN.toggle.out.every((v) => typeof v === 'boolean')).toBe(true)
    expect(GOLDEN.select.out[1]).toBe('')
  })
})
