// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { t } from '@/i18n/index.js'
import View from './RelationField.vue'
import { mountField, optionEls, pickOption, resetOverlays, settle } from '../fieldTestKit.js'

const mocks = vi.hoisted(() => ({ list: vi.fn(), app: { locale: 'kk' } }))
vi.mock('@/api/index.js', () => ({ api: { collections: { list: mocks.list } } }))
vi.mock('@/stores/app.js', () => ({ app: mocks.app }))
vi.mock('@/schema/collections.js', () => ({ getCollectionConfig: () => ({ titleField: 'title' }) }))
let m, props
beforeEach(() => { mocks.list.mockReset(); mocks.list.mockResolvedValue([{ id: 'one', title: 'Қазақша', translated: true }, { id: 'two', title: 'Русский автор', translated: false }, { id: 'three', title: 'Hidden untranslated', translated: false }]) })
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
async function mount(multi, value, extra = {}) {
  props = reactive({ field: { k: 'author', t: 'relation', to: `authors-${multi}`, label: 'Author', multi, ...extra }, modelValue: value, path: 'author', 'onUpdate:modelValue': (v) => { props.modelValue = v } })
  m = await mountField(View, props)
  await settle(); await settle()
}

it('shows a selected untranslated relation with its source title, permits clearing it and keeps it unavailable for new selections', async () => {
  await mount(false, 'two')
  const combo = m.root.querySelector('span[role=combobox]')
  // the chosen record is out of the list of PrimeVue (it is disabled), its name is looked up in the full list by the #value slot
  expect(combo.textContent).toContain('Русский автор')
  expect(combo.textContent).toContain(t('forms.relation_untranslated', { title: '' }).trim())
  combo.click(); await settle()
  const options = optionEls()
  const two = options.find((o) => o.textContent.includes('Русский автор'))
  expect(two.getAttribute('aria-disabled')).toBe('true')
  expect(options.some((o) => o.textContent.includes('Hidden untranslated'))).toBe(false) // an untranslated record that is not chosen is not offered
  expect(options.map((o) => o.textContent.trim())[0]).toBe(t('forms.relation_none'))
  await pickOption(combo, t('forms.relation_none'))
  expect(props.modelValue).toBe('')
  expect(combo.textContent.trim()).toBe(t('forms.relation_none')) // the empty choice shows its own label
  combo.click(); await settle()
  expect(optionEls().some((o) => o.textContent.includes('Русский автор'))).toBe(false)
})

it('picking the same record again sends nothing', async () => {
  await mount(false, 'one')
  const spy = vi.fn(); props['onUpdate:modelValue'] = (v) => { spy(v); props.modelValue = v }
  const combo = m.root.querySelector('span[role=combobox]')
  await pickOption(combo, 'Қазақша')
  expect(spy).not.toHaveBeenCalled()
  await pickOption(combo, t('forms.relation_none'))
  expect(spy).toHaveBeenCalledTimes(1)
  expect(spy).toHaveBeenCalledWith('')
})

it('keeps untranslated and deleted multi-relations visible and removable', async () => {
  await mount(true, ['two', 'gone'])
  const list = m.root.querySelector('ul[role=listbox]')
  expect(list.textContent).toContain('Русский автор')
  expect(list.textContent).toContain(t('forms.relation_gone'))
  expect(list.textContent).not.toContain('Hidden untranslated')
  const chosen = [...list.querySelectorAll('li[aria-selected=true]')]
  expect(chosen).toHaveLength(2)
  chosen[0].click(); await settle()
  expect(props.modelValue).toEqual(['gone'])
  expect(list.textContent).not.toContain('Русский автор')
  // one click on an item ticks it, in the order of the clicks
  list.querySelector('li[aria-selected=false]').click(); await settle()
  expect(props.modelValue).toEqual(['gone', 'one'])
})

it('says Loading in the empty choice and in the empty list while the records come', async () => {
  mocks.list.mockReturnValue(new Promise(() => {}))
  await mount(false, '', { to: 'authors-slow' })
  expect(m.root.querySelector('span[role=combobox]').textContent.trim()).toBe(t('forms.loading'))
})
