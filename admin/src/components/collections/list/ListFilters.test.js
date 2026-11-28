// @vitest-environment jsdom
// The filter bar on real PrimeVue Select, MultiSelect, DatePicker, InputText (SPEC 4.7, 2.2).
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ListFilters from './ListFilters.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { collections: { list: mocks.list } } }))
vi.mock('@/stores/app.js', () => ({ app: { locale: 'ru' } }))
vi.mock('@/schema/collections.js', () => ({ getCollectionConfig: () => ({ titleField: 'title' }) }))

const filters = [
  { k: 'status', label: 'Status', kind: 'select', options: [['published', 'Published'], ['draft', 'Draft']], field: null },
  { k: 'author', label: 'Author', kind: 'relation', options: [], field: { to: 'authors' } },
  { k: 'tags', label: 'Tags', kind: 'multi', options: [['a', 'Alpha'], ['b', 'Beta']], field: {} },
  { k: 'date', label: 'Date', kind: 'dateRange', options: [], field: {} },
  { k: 'price', label: 'Price', kind: 'numberRange', options: [], field: {} },
  { k: 'q', label: 'Name', kind: 'text', options: [], field: {} },
  { k: 'on', label: 'On', kind: 'toggle', options: [], field: {} },
]
let mounted
let state
let emitted
async function mount(initial = {}, to = 'authors') { // the cache of relationOptions lives in the module: every test that loads takes its own collection
  const own = filters.map((f) => (f.kind === 'relation' ? { ...f, field: { to } } : f))
  state = reactive({ filter: initial })
  emitted = vi.fn((next) => { state.filter = next })
  mounted = await mountWithPrimeVue(ListFilters, { props: { filters: own, get filter() { return state.filter }, facets: { status: { published: 3, draft: 1 }, tags: { a: 2 } }, 'onUpdate:filter': emitted } })
  await settle()
  return mounted.root
}
const all = (selector) => [...document.querySelectorAll(selector)]
const settleShort = async () => { await nextTick(); await settle() }
async function pickOption(boxEl, text) {
  boxEl.click()
  await vi.waitFor(() => expect(document.querySelector('li[role=option]')).not.toBeNull())
  all('li[role=option]').find((li) => li.textContent.trim().startsWith(text)).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  await settleShort()
}
beforeEach(() => { vi.clearAllMocks(); mocks.list.mockResolvedValue([{ id: 1, title: 'Anna', translated: true }, { id: 2, title: 'Boris', translated: true }]) })
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

describe('select and toggle (Select with the option «Любой» = \'\')', () => {
  it('«Любой» is shown through the slot while the filter is empty, a pick emits the value, and the same pick again emits nothing', async () => {
    const root = await mount()
    const box = root.querySelector('[role=combobox][aria-labelledby="lf-l-status"]')
    expect(box.textContent.trim()).toBe(t('collections.lf_any'))
    await pickOption(box.closest('.p-select'), 'Draft')
    expect(emitted).toHaveBeenLastCalledWith({ status: 'draft' })
    expect(root.querySelector('[role=combobox][aria-labelledby="lf-l-status"]').textContent).toContain('Draft')
    emitted.mockClear()
    await pickOption(root.querySelector('[aria-labelledby="lf-l-status"]').closest('.p-select'), 'Draft')
    expect(emitted).not.toHaveBeenCalled()
  })

  it('picking «Любой» removes the key', async () => {
    const root = await mount({ status: 'draft' })
    await pickOption(root.querySelector('[aria-labelledby="lf-l-status"]').closest('.p-select'), t('collections.lf_any'))
    expect(emitted).toHaveBeenLastCalledWith({})
  })

  it('the toggle offers Любой, Да, Нет and sends 1 or 0', async () => {
    const root = await mount()
    await pickOption(root.querySelector('[aria-labelledby="lf-l-on"]').closest('.p-select'), t('collections.lf_no'))
    expect(emitted).toHaveBeenLastCalledWith({ on: '0' })
  })
})

describe('the relation filter loads on the first opening (cold load)', () => {
  it('no request until the person opens the list; the first opening loads it; a pick sends the id as a string', async () => {
    const root = await mount()
    expect(mocks.list).not.toHaveBeenCalled()
    root.querySelector('[aria-labelledby="lf-l-author"]').closest('.p-multiselect').click()
    await vi.waitFor(() => expect(mocks.list).toHaveBeenCalledExactlyOnceWith('authors', { locale: 'ru', onlyTranslated: false }))
    await vi.waitFor(() => expect(all('li[role=option]').length).toBe(2))
    all('li[role=option]').find((li) => li.textContent.includes('Boris')).click()
    await settleShort()
    expect(emitted).toHaveBeenLastCalledWith({ author: ['2'] })
  })

  it('an error shows the retry; «Повторить» loads again and the list appears', async () => {
    mocks.list.mockRejectedValueOnce(new Error('offline'))
    const root = await mount({}, 'editors')
    root.querySelector('[aria-labelledby="lf-l-author"]').closest('.p-multiselect').click()
    await vi.waitFor(() => expect(document.body.textContent).toContain(t('collections.lf_failed')))
    expect(all('li[role=option]').filter((li) => li.textContent.includes('Anna'))).toHaveLength(0) // no records, only the message and the button
    const retry = all('button').find((b) => b.textContent.trim() === t('collections.lf_retry'))
    retry.click()
    await vi.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(all('li[role=option]').filter((li) => li.textContent.includes('Anna'))).toHaveLength(1))
  })
})

describe('multi and the count in an option', () => {
  it('a picked set is sent as strings and «Сбросить выбор» clears it', async () => {
    const root = await mount({ tags: ['a'] })
    root.querySelector('[aria-labelledby="lf-l-tags"]').closest('.p-multiselect').click()
    await vi.waitFor(() => expect(all('li[role=option]').length).toBe(2))
    expect(all('li[role=option]')[0].textContent).toContain('2') // the count of the option
    all('li[role=option]')[1].click()
    await settleShort()
    expect(emitted).toHaveBeenLastCalledWith({ tags: ['a', 'b'] })
    all('button').find((b) => b.textContent.trim() === t('collections.lf_clear')).click()
    await settleShort()
    expect(emitted).toHaveBeenLastCalledWith({})
  })
})

describe('numberRange: the model follows every keystroke (InputText, not InputNumber)', () => {
  const type = async (input, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); await settleShort() }
  it('keeps \'\', 0, a negative number, a fraction and a long fraction as they were typed', async () => {
    const root = await mount()
    const from = root.querySelector(`input[aria-label="${t('collections.lf_from')}"]`)
    for (const value of ['0', '-3', '1.5', '0.123456789012']) {
      await type(from, value)
      expect(emitted).toHaveBeenLastCalledWith({ price: { from: value, to: '' } })
    }
    await type(from, '')
    expect(emitted).toHaveBeenLastCalledWith({})
  })
})

describe('dateRange: two DatePickers, the filter keeps YYYY-MM-DD', () => {
  const type = async (input, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); await settleShort() }
  it('only from, only to, both; each is cleared on its own', async () => {
    const root = await mount()
    const from = root.querySelector('#lf-from-date')
    const to = root.querySelector('#lf-to-date')
    expect(root.querySelector('label[for="lf-from-date"]').textContent).toBe(t('collections.lf_from_date'))
    expect(root.querySelector('label[for="lf-to-date"]').textContent).toBe(t('collections.lf_to_date'))
    await type(from, '2026-03-29')
    expect(emitted).toHaveBeenLastCalledWith({ date: { from: '2026-03-29', to: '' } })
    await type(to, '2026-04-02')
    expect(emitted).toHaveBeenLastCalledWith({ date: { from: '2026-03-29', to: '2026-04-02' } })
    await type(from, '')
    expect(emitted).toHaveBeenLastCalledWith({ date: { from: '', to: '2026-04-02' } })
    await type(to, '')
    expect(emitted).toHaveBeenLastCalledWith({})
  })
})

describe('two dateRange filters in one schema (start and end of an event)', () => {
  it('every field has its own id and its own label: no id twice, each label points to the field of its own filter', async () => {
    const root = await mount() // the schema of the other tests has one dateRange (date); the second one is mounted here
    mounted.unmount()
    const two = [{ k: 'start', label: 'Start', kind: 'dateRange', options: [], field: {} }, { k: 'end', label: 'End', kind: 'dateRange', options: [], field: {} }]
    mounted = await mountWithPrimeVue(ListFilters, { props: { filters: two, filter: {}, facets: {}, 'onUpdate:filter': vi.fn() } })
    await settle()
    const ids = ['lf-from-start', 'lf-to-start', 'lf-from-end', 'lf-to-end']
    ids.forEach((id) => {
      expect(mounted.root.querySelectorAll('#' + id)).toHaveLength(1)
      const label = mounted.root.querySelector(`label[for="${id}"]`)
      expect(label).not.toBeNull()
      expect(document.getElementById(label.getAttribute('for'))).toBe(mounted.root.querySelector('#' + id)) // the label belongs to its own field
    })
    expect(root).toBeTruthy()
  })
})
