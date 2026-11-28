// @vitest-environment jsdom
// The list of a collection when the server fails: the error with a retry, the search and the filters that stay (real PrimeVue components, SPEC 4.7 2.1).
import { nextTick } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import View from './CollectionList.vue'
import listPagerSource from './list/ListPager.vue?raw'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetOverlays } from '@/test/mountWithPrimeVue.js'
import { t } from '@/i18n/index.js'
import '@/test/overlayKit.js' // the stubs of matchMedia and ResizeObserver that Select needs in jsdom
const { query, prefs } = vi.hoisted(() => ({ query: vi.fn(), prefs: vi.fn() }))
vi.mock('@/stores/app.js', () => ({ app: { locale: 'ru', languages: { main: 'ru', list: [{ code: 'ru' }] }, collections: [] }, can: () => true, refreshCounters: vi.fn(), useLocaleGuard: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({}), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { collections: { query }, prefs: { get: prefs, put: async () => ({}) } } }))
vi.mock('./actions/useActions.js', () => ({ useActions: () => ({ at: () => [], busy: { value: false }, dialog: { busy: false } }) }))
let mounted
const tick = async () => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await nextTick() } }
const cfg = { key: 'team', title: 'Team', description: '', newLabel: 'Add person', titleField: 'title', empty: { title: 'No people yet', text: 'Add your first person' }, tabs: [] }
beforeEach(() => { query.mockReset(); prefs.mockReset().mockResolvedValue({}) })
afterEach(async () => { mounted?.unmount(); mounted = null; await resetOverlays(); document.body.innerHTML = ''; vi.useRealTimers() })
async function mountList() {
  mounted = await mountWithPrimeVue(View, { props: { cfg } })
  await tick()
  return { host: mounted.root, state: mounted.vm.$.setupState }
}
it('keeps the pager as a Paginator #container (SPEC 13.3 I13) and nothing of the old markup', () => {
  expect(listPagerSource).toContain("from 'primevue/paginator'")
  expect(listPagerSource).toContain('#container')
  expect(listPagerSource).not.toMatch(/<select|<button/)
})
it('shows the server error and retry until a successful empty response arrives', async () => {
  query.mockRejectedValueOnce(new Error('Service unavailable')).mockResolvedValueOnce({ items: [], total: 0, page: 1, perPage: 50 })
  const { host } = await mountList()
  expect(host.querySelector('[role=alert]').textContent).toContain('Service unavailable')
  expect(host.textContent).not.toContain('No people yet')
  host.querySelector('[role=alert] button').click(); await tick()
  expect(host.querySelector('[role=alert]')).toBeNull()
  expect(host.textContent).toContain('No people yet')
  expect(query).toHaveBeenCalledTimes(2)
})

it('keeps search, reset and known pagination usable after a list error', async () => {
  query.mockResolvedValueOnce({ items: [{ id: 'one', title: 'One', translated: true }], total: 120, page: 1, perPage: 50 })
  const { host, state } = await mountList()
  state.ls.state.q = 'broken search'; state.ls.state.filter = { status: 'draft' }; await tick()
  query.mockRejectedValueOnce(new Error('Search unavailable')); await state.load(); await tick()
  expect(host.querySelector('[role=alert]').textContent).toContain('Search unavailable')
  expect(host.querySelector('#cl-q')?.value).toBe('broken search')
  expect(state.ls.state.filter.status).toBe('draft')
  expect(host.querySelector('.lf .p-select-label')?.textContent).toContain(t('collections.filter_drafts')) // the status select shows the chosen label
  expect(host.querySelector('.cl-reset')).not.toBeNull()
  expect(host.querySelector('.lp')).not.toBeNull()
  expect(host.querySelector('table')).toBeNull()
  host.querySelector('.cl-reset').click(); await tick()
  expect(state.ls.state.q).toBe('')
})
it('keeps the loading placeholder throughout automatic recovery from a stale 422 preference', async () => {
  vi.useFakeTimers()
  prefs.mockResolvedValueOnce({ sort: 'updatedAt' })
  query.mockRejectedValueOnce({ status: 422, message: 'Stale sort' })
  let finish
  query.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  const { host } = await mountList()
  expect(query).toHaveBeenCalledTimes(1)
  expect(host.textContent).not.toContain('No people yet')
  expect(host.querySelector('.cl-pad')).not.toBeNull()
  await vi.advanceTimersByTimeAsync(220); await tick()
  expect(query).toHaveBeenCalledTimes(2)
  expect(host.textContent).not.toContain('No people yet')
  finish({ items: [], total: 0, page: 1, perPage: 50 }); await tick()
  expect(host.textContent).toContain('No people yet')
})
