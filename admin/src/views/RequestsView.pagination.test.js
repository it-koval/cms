// @vitest-environment jsdom
// The list of requests on the real PrimeVue DataTable, DataView, Select, Paginator (SPEC 2.5, 2.2): a table from 768 px, cards on a phone, the filters in a sheet on a phone.
import { h, nextTick } from 'vue'
import { parse } from '@vue/compiler-sfc'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Requests from './RequestsView.vue'
import source from './RequestsView.vue?raw'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'
const mocks = vi.hoisted(() => ({ list: vi.fn(), vp: null, push: vi.fn() }))
vi.mock('@/utils/viewport.js', async () => {
  mocks.vp = (await import('vue')).reactive({ phone: true, compact: true, touch: true })
  return { vp: mocks.vp }
})
vi.mock('@/stores/app.js', () => ({ app: { languages: { main: 'ru', list: [{ code: 'ru' }] } }, can: () => true, refreshCounters: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: {}, query: {} }), useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/api/index.js', () => ({ api: { requests: { list: mocks.list, forms: async () => [{ key: 'short', title: 'Contact' }, { key: 'long', title: 'A very long form title for customers requesting a detailed individual consultation with the project team' }] }, prefs: { get: async () => 'table', put: async () => ({}) } } }))
vi.mock('@/components/requests/RequestDrawer.vue', () => ({ default: { emits: ['changed'], render() { return h('button', { 'data-request-changed': '', onClick: () => this.$emit('changed') }) } } }))
const longTitle = 'A very long form title for customers requesting a detailed individual consultation with the project team'
const records = Array.from({ length: 120 }, (_, index) => ({ id: index + 1, phone: '+7 900 123 45 67', dt: '2026-11-24T10:00:00Z', city: 'City', form: index % 2 ? 'long' : 'short', place: index % 2 ? longTitle : 'Contact', work: 'new' }))
let mounted
vi.setConfig({ testTimeout: 20000 }) // the whole screen on the real PrimeVue: the busy full run needs more than the default five seconds
const tick = async () => { for (let i = 0; i < 7; i++) { await Promise.resolve(); await nextTick() } await settle() }
const q = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const button = (label) => all('button').find((el) => el.getAttribute('aria-label') === label || el.textContent.trim() === label)
/** Picks an option of a PrimeVue Select: opens it by a click on its box, then the option answers a mousedown (as the library does). */
async function pickOption(selectEl, text) {
  selectEl.closest('.p-select').click()
  await vi.waitFor(() => expect(document.querySelector('li[role=option]')).not.toBeNull())
  all('li[role=option]').find((li) => li.textContent.trim() === text).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  await tick()
}
const combo = (label) => q(`[role=combobox][aria-label="${label}"]`)
beforeEach(() => {
  vi.clearAllMocks()
  mocks.list.mockImplementation(async ({ page, perPage, form }) => {
    const selected = records.filter((row) => !form || row.form === form)
    return { items: selected.slice((page - 1) * perPage, page * perPage), total: selected.length, page, perPage }
  })
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; document.head.querySelectorAll('[data-requests-test]').forEach((el) => el.remove()); await resetAll() })
async function mount(width) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  Object.assign(mocks.vp, { phone: width < 768, compact: width < 768, touch: width < 768 })
  // the scoped styles of the screen go into the head, so computed styles are the real ones; :deep(x) loses its wrapper (the scope attribute is not needed in a test)
  const style = document.createElement('style'); style.dataset.requestsTest = ''
  style.textContent = parse(source).descriptor.styles.map((sheet) => sheet.content).join('\n').replace(/:deep\(([^)]*)\)/g, '$1'); document.head.append(style)
  mounted = await mountWithPrimeVue(Requests)
  await tick()
  return mounted.root
}
const forms = (root) => (mocks.vp.phone ? [...root.querySelectorAll('.rq-card-form')] : [...root.querySelectorAll('tbody td.rq-form')])
it.each([375, 320, 1280])('keeps short and long form names complete in their cells (a card on a phone, a table cell from 768 px) at %ipx', async (width) => {
  const root = await mount(width)
  const cells = forms(root)
  expect(cells).toHaveLength(50)
  expect(cells.slice(0, 2).map((cell) => cell.textContent.trim())).toEqual(['Contact', longTitle])
  cells.slice(0, 2).forEach((cell) => expect(getComputedStyle(cell).overflowWrap).toBe('anywhere')) // a long name wraps in a card (.rq-card-form) and in a cell (td.rq-form), so 320 and 375 px do not scroll sideways
  if (width < 768) {
    expect(root.querySelector('table')).toBeNull() // a phone has cards, no table
    expect(root.querySelectorAll('.rq-pc')).toHaveLength(50)
  } else {
    expect(root.querySelector('.p-datatable')).not.toBeNull()
    expect(root.querySelector('.at-list')).toBeNull()
    cells.slice(0, 2).forEach((cell) => expect(cell.querySelector('.p-tag')).toBeNull())
  }
})
it.each([375, 320, 1280])('loads the next server page and resets to page one when the form filter changes at %ipx', async (width) => {
  const root = await mount(width)
  expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, perPage: 50, form: '' }))
  button(t('collections.lp_next')).click(); await tick()
  expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, perPage: 50 }))
  expect(root.querySelector('.rq-id, .rq-pc b.num').textContent).toContain('51')
  if (width < 768) { button(t('ui.filters')).click(); await tick() }
  await pickOption(combo(t('ui.rq_form')), longTitle)
  expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, perPage: 50, form: 'long' }))
  expect(root.querySelector('.rq-id, .rq-pc b.num').textContent).toContain('2')
  expect(forms(root).every((cell) => cell.textContent.trim() === longTitle)).toBe(true)
  if (width < 768) { button(t('ui.done')).click(); await tick() }
  await pickOption(q('.lp [role=combobox]'), '25')
  expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, perPage: 25, form: 'long' }))
  expect(forms(root)).toHaveLength(25)
})

it('names the period filter «Период» for assistive technology, like the other filters', async () => {
  await mount(1280)
  expect(combo(t('ui.rq_period'))).not.toBeNull()
  ;['ui.rq_status', 'ui.rq_form'].forEach((key) => expect(combo(t(key))).not.toBeNull()) // the neighbours keep their names
})

it('picking the form that is already chosen does not reload the list', async () => {
  await mount(1280)
  await pickOption(combo(t('ui.rq_form')), 'Contact')
  const calls = mocks.list.mock.calls.length
  await pickOption(combo(t('ui.rq_form')), 'Contact') // the same option again: Select announces it, the screen does nothing
  expect(mocks.list).toHaveBeenCalledTimes(calls)
})

it.each([375, 1280])('keeps the existing row connected and focused while the drawer refreshes its page at %ipx', async (width) => {
  const root = await mount(width)
  const row = width < 768 ? root.querySelector('.rq-pc') : root.querySelector('tbody tr') // a card on a phone, a table row from 768 px
  if (width >= 768) expect(row.getAttribute('tabindex')).toBe('0') // a row is reachable by Tab and opens with Enter and Space
  row.focus()
  let finish
  mocks.list.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  document.querySelector('[data-request-changed]').click(); await tick()
  expect(root.querySelector(width < 768 ? '.rq-pc' : 'tbody tr')).toBe(row)
  expect(document.activeElement).toBe(row)
  expect(row.closest('[aria-busy]').getAttribute('aria-busy')).toBe('true')
  finish({ items: records.slice(0, 50), total: 120, page: 1, perPage: 50 }); await tick()
  expect(row.closest('[aria-busy]').getAttribute('aria-busy')).toBe('false')
})

it('opens a row with Enter and with Space, and a click on a row too', async () => {
  const root = await mount(1280)
  const row = root.querySelector('tbody tr')
  row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
  expect(mocks.push).toHaveBeenCalledTimes(2)
  expect(mocks.push).toHaveBeenLastCalledWith({ name: 'requests', params: { id: 1 } })
  row.click()
  expect(mocks.push).toHaveBeenCalledTimes(3)
})

it('uses the returned cursors for adjacent pages and clears them for filter changes', async () => {
  mocks.list.mockResolvedValueOnce({ items: records.slice(0, 50), total: 120, page: 1, perPage: 50, nextCursor: 'older-than-50', previousCursor: null })
  await mount(375)
  mocks.list.mockResolvedValueOnce({ items: records.slice(50, 100), total: 120, page: 2, perPage: 50, nextCursor: 'older-than-100', previousCursor: 'newer-than-51' })
  button(t('collections.lp_next')).click(); await tick()
  expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, cursor: 'older-than-50' }))
  button(t('collections.lp_prev')).click(); await tick()
  expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, cursor: 'newer-than-51' }))
  button(t('ui.filters')).click(); await tick()
  await pickOption(combo(t('ui.rq_form')), longTitle)
  expect(mocks.list.mock.lastCall[0]).not.toHaveProperty('cursor')
})
