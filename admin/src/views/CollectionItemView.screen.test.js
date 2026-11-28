// @vitest-environment jsdom
// One record on the real PrimeVue Tabs, Button, Popover (SPEC 4.7 2.3, 2.4): the tabs have the roles tab and tabpanel, an error in another tab opens it, the publish popover returns the focus.
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import View from './CollectionItemView.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), publish: vi.fn(), route: null, cfg: null }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.route, useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { collections: mocks }, isConflict: () => false, whileClosing: (fn) => fn() }))
vi.mock('@/stores/app.js', () => ({ app: { locale: 'ru', languages: { main: 'ru', list: [{ code: 'ru' }] }, user: null, siteInfo: { domain: 'example.org', name: 'Site' } }, can: () => true, refreshCounters: vi.fn(), switchContentLocale: vi.fn(), useLocaleGuard: vi.fn() }))
vi.mock('@/schema/collections.js', async (importOriginal) => ({ ...(await importOriginal()), getCollectionConfig: () => mocks.cfg }))
vi.mock('@/components/collections/actions/useActions.js', () => ({ useActions: () => ({ at: () => [], busy: { value: false }, dialog: { busy: false, open: false, ids: [], input: {} }, resource: () => ({}) }) }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: vi.fn(), error: vi.fn() }) }))
vi.mock('@/components/ui/useConfirm.js', async (importOriginal) => ({ ...(await importOriginal()), useConfirm: () => vi.fn().mockResolvedValue(true) }))

let mounted
const q = (s) => document.querySelector(s)
async function mount() {
  mounted = await mountWithPrimeVue(View)
  await settle()
  return { root: mounted.root, state: mounted.vm.$.setupState }
}
beforeEach(() => {
  vi.clearAllMocks()
  Element.prototype.scrollIntoView = vi.fn()
  mocks.route = reactive({ name: 'collection-item', params: { col: 'team', id: 'one' }, query: {}, path: '/collections/team/one' })
  mocks.cfg = { key: 'team', title: 'Команда', titleField: 'title', description: '', tabs: [
    { key: 'main', label: 'Основное', fields: [{ k: 'title', t: 'text', label: 'Название', req: true }] },
    { key: 'seo', label: 'Для поисковиков', fields: [{ k: 'seoTitle', t: 'text', label: 'Заголовок для поиска' }] },
  ] }
  mocks.get.mockResolvedValue({ translated: true, item: { id: 'one', title: 'Hello', seoTitle: '', version: 'v1', status: 'draft', updatedAt: '2026-11-24T10:00:00Z' }, published: null, locales: {} })
  mocks.update.mockResolvedValue({ version: 'v2' })
  mocks.publish.mockResolvedValue({})
})
afterEach(async () => { await settle(); mounted?.state?.saver?.reset(); mounted?.unmount(); mounted = null; await resetAll() })

describe('the tabs of the record', () => {
  it('are a tablist with roles tab and tabpanel; only the open panel has content; arrows switch (selectOnFocus)', async () => {
    const { root } = await mount()
    const tabs = [...root.querySelectorAll('[role=tab]')]
    expect(tabs.map((tb) => tb.textContent.trim())).toEqual(['Основное', 'Для поисковиков'])
    expect(root.querySelector('[role=tablist]').getAttribute('aria-label')).toBe(t('collections.iv_sections'))
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(root.querySelector('[role=tabpanel]').textContent).toContain('Название')
    tabs[0].focus()
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }))
    await settle()
    expect(root.querySelectorAll('[role=tab]')[1].getAttribute('aria-selected')).toBe('true')
    expect(root.querySelector('[role=tabpanel]').textContent).toContain('Заголовок для поиска')
  })

  it('focusError of a field of the other tab opens that tab and puts the focus in the field', async () => {
    const { root, state } = await mount()
    await state.focusError('seoTitle')
    await settle()
    expect(root.querySelectorAll('[role=tab]')[1].getAttribute('aria-selected')).toBe('true')
    expect(root.querySelector('[role=tabpanel] input')).not.toBeNull()
    expect(document.activeElement).toBe(root.querySelector('[role=tabpanel] input'))
  })

  it('a record with one tab has no tablist', async () => {
    mocks.cfg.tabs = [mocks.cfg.tabs[0]]
    const { root } = await mount()
    expect(root.querySelector('[role=tablist]')).toBeNull()
    expect(root.querySelector('[role=tabpanel]').textContent).toContain('Название')
  })
})

describe('the publish popover', () => {
  it('opens under the button with aria-expanded, and Escape closes it with one press and gives the focus back to the button', async () => {
    const { root } = await mount()
    const publish = [...root.querySelectorAll('.actions button')].find((b) => b.textContent.trim().startsWith(t('collections.publish')))
    expect(publish.getAttribute('aria-haspopup')).toBe('dialog')
    expect(publish.getAttribute('aria-expanded')).toBe('false')
    publish.focus()
    publish.click()
    await settle()
    expect(q('.p-popover')).not.toBeNull()
    expect(publish.getAttribute('aria-expanded')).toBe('true')
    pressEscape()
    await settle()
    expect(q('.p-popover')).toBeNull()
    expect(publish.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(publish)
  })

  it('«Опубликовать» in the popover publishes (2 clicks from the page: the button, the confirmation)', async () => {
    const { root } = await mount()
    const publish = [...root.querySelectorAll('.actions button')].find((b) => b.textContent.trim().startsWith(t('collections.publish')))
    publish.click()
    await settle()
    const confirm = [...document.querySelectorAll('.p-popover button')].find((b) => b.textContent.trim() === t('collections.pp_publish_all'))
    confirm.click()
    await vi.waitFor(() => expect(mocks.publish).toHaveBeenCalledTimes(1))
  })
})
