// @vitest-environment jsdom
// Every type of field of the schema draws with PrimeVue and no component is left unregistered: a forgotten import would show as an empty place and a warning (SPEC 4.5.10 №11).
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FieldRenderer from './FieldRenderer.vue'
import SchemaForm from '../SchemaForm.vue'
import { mountField, resetOverlays, settle } from '../fieldTestKit.js'

const mocks = vi.hoisted(() => ({ pages: vi.fn(), list: vi.fn(), app: { locale: 'ru' } }))
vi.mock('@/api/index.js', () => ({ api: { pages: { list: mocks.pages }, collections: { list: mocks.list } } }))
vi.mock('@/stores/app.js', () => ({ app: mocks.app }))
vi.mock('@/schema/collections.js', () => ({ getCollectionConfig: () => ({ titleField: 'title' }) }))
vi.mock('../MediaPickerDialog.vue', () => ({ default: { render: () => null } }))

let m, warn
beforeEach(() => { mocks.pages.mockResolvedValue([]); mocks.list.mockResolvedValue([]); warn = vi.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(async () => { m?.unmount(); m = null; warn.mockRestore(); await resetOverlays() })

const FIELDS = [
  { k: 'a', t: 'text', label: 'A' }, { k: 'b', t: 'text', label: 'B', inputType: 'date' }, { k: 'c', t: 'text', label: 'C', inputType: 'datetime-local' },
  { k: 'd', t: 'textarea', label: 'D' }, { k: 'e', t: 'number', label: 'E' }, { k: 'f', t: 'toggle', label: 'F' },
  { k: 'g', t: 'select', label: 'G', opts: [['x', 'X']] }, { k: 'h', t: 'link', label: 'H' }, { k: 'i', t: 'image', label: 'I' },
  { k: 'j', t: 'photos', label: 'J' }, { k: 'l', t: 'relation', label: 'L', to: 'rel-a' }, { k: 'n', t: 'relation', label: 'N', to: 'rel-b', multi: true },
  { k: 'o', t: 'repeater', label: 'O', sub: [{ k: 'title', t: 'text', label: 'T' }] }, { k: 'p', t: 'readonly', label: 'P', text: 'Edit it elsewhere', link: '/x', linkText: 'there' },
]
const unresolved = () => warn.mock.calls.map((c) => c.join(' ')).filter((s) => /Failed to resolve (component|directive)/.test(s))

describe('every field type', () => {
  it.each(FIELDS.map((f) => [`${f.t}${f.inputType ? ' ' + f.inputType : ''}${f.multi ? ' multi' : ''}`, f]))('%s draws and resolves every component', async (_name, f) => {
    m = await mountField(FieldRenderer, reactive({ field: f, path: f.k, modelValue: undefined }))
    await settle()
    expect(m.root.querySelector(`[data-field-path="${f.k}"]`), 'the field is drawn').toBeTruthy()
    expect(m.root.querySelector('.lbl').textContent).toContain(f.label)
    expect(unresolved()).toEqual([])
  })
  it('the whole form draws at once, under Fluid, and takes its focus targets', async () => {
    m = await mountField(SchemaForm, reactive({ schema: FIELDS.filter((f) => f.t !== 'readonly'), modelValue: {} }))
    await settle()
    expect(m.root.querySelector('.p-fluid, .schema-form')).toBeTruthy()
    expect(m.root.querySelectorAll('[data-focus-target]').length).toBeGreaterThanOrEqual(11)
    expect(unresolved()).toEqual([])
  })
})
