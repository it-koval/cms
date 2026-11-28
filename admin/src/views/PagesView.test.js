// @vitest-environment jsdom
import { createApp, h, nextTick, ssrContextKey } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import View from './PagesView.vue'
import { setLanguages } from '@/utils/locales.js'
import { onLang } from '@/utils/langWords.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { settle as settleOverlays } from '@/test/overlayKit.js'

const realRender = View.render // the other tests of this file replace it with `() => null` and read the setup state

const mocks = vi.hoisted(() => ({ app: null, list: vi.fn(), push: vi.fn(), replace: vi.fn(), removeTranslation: vi.fn(), saveDraft: vi.fn(), confirm: vi.fn(), toast: vi.fn(), template: '', toggle: null }))
vi.mock('@/stores/app.js', async () => {
  mocks.app = (await import('vue')).reactive({ locale: 'kk', languages: { main: 'ru', list: [{ code: 'ru' }, { code: 'kk' }] }, siteInfo: { domain: 'test' }, user: null })
  return { app: mocks.app, can: () => true }
})
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { template: mocks.template } }), useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  RouterLink: { props: ['to'], render() { return h('a', { href: typeof this.to === 'string' ? this.to : this.to.path }, this.$slots.default?.()) } },
}))
vi.mock('@/api/index.js', () => ({ api: { pages: { list: mocks.list, removeTranslation: mocks.removeTranslation, saveDraft: mocks.saveDraft } }, isConflict: () => false }))
vi.mock('@/components/ui/useConfirm.js', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('@/components/ui/useToast.js', () => ({ useToast: () => ({ show: mocks.toast, error: vi.fn() }) }))
vi.mock('@/components/pages/pageTemplateRules.js', () => ({ hasFlatList: (tpl) => !!tpl, flatWords: () => ({}), isLeafPage: () => false, isRootPage: (p) => p.template === 'home', newPageChoices: () => [] }))
vi.mock('@/schema/templates.js', () => ({ canPlace: () => true, getTemplate: (key) => key ? { key } : null, listingSwitch: () => mocks.toggle, templateName: () => '', templatesFor: () => [{ key: 'page', name: 'Page' }] }))

let mounted, state
const settle = async () => { await Promise.resolve(); await nextTick(); await Promise.resolve(); await nextTick() }
const row = (id = 'p1', template = 'page') => ({ id, template, parentId: null, locale: 'kk', translated: true, title: id, status: 'published', fields: {}, locales: { ru: { status: 'published' }, kk: { status: 'published', published: true } } })
async function mount() {
  View.render = () => null
  mounted = createApp({ render: () => h(View) })
  mounted.provide(ssrContextKey, { modules: new Set() })
  mounted.mount(document.createElement('div'))
  state = mounted._instance.subTree.component.setupState
  await settle()
}
beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  mocks.template = ''
  mocks.toggle = null
  mocks.app.locale = 'kk'
  setLanguages(mocks.app.languages)
  mocks.list.mockResolvedValue([row('home', 'home'), row('child')])
})
afterEach(() => { mounted?.unmount(); vp.phone = false; document.body.innerHTML = '' })

it('shows translated and missing language versions and permits unpublishing a secondary home with live children', async () => {
  await mount()
  expect(mocks.list).toHaveBeenCalledWith({ locale: 'kk' })
  state.menuRow = state.allPages[0]
  expect(state.m.unpublish).toBe(true)
  mocks.app.locale = 'ru'
  expect(state.m.unpublish).toBe(false)
  state.menuRow = { ...row(), translated: false, status: 'missing' }
  expect(state.m.settingsOff).toBe(true)
  expect(state.m.publish).toBe(false)
})

it('creates in the main language through a navigable language URL while retaining the list language', async () => {
  await mount()
  await state.onCreated({ id: 'new', title: 'Новая' })
  expect(mocks.push).toHaveBeenCalledWith('/pages/new?lang=ru')
  expect(mocks.app.locale).toBe('kk')
})

it('lets the newer list request win when an earlier request returns late', async () => {
  await mount()
  let finish
  mocks.list.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  const old = state.load()
  mocks.list.mockResolvedValueOnce([row('latest')])
  await state.load()
  finish([row('stale')])
  await old
  expect(state.allPages[0].id).toBe('latest')
})

it('does not open the current page language while the native version selector is being opened', async () => {
  await mount()
  state.onRow(row(), { target: document.createElement('select') })
  expect(mocks.push).not.toHaveBeenCalled()
})

it('does not claim that a secondary home cannot be unpublished', async () => {
  mocks.list.mockResolvedValue([row('home', 'home')])
  await mount()
  state.menuRow = state.allPages[0]
  expect(state.m.unpublish).toBe(true)
  expect(state.m.note).not.toBe(t('pages.home_locked_note'))
  mocks.app.locale = 'ru'
  expect(state.m.note).toBe(t('pages.home_locked_note'))
})

it('undoes a page toggle in its original language and patches only that field', async () => {
  mocks.template = 'product'
  mocks.toggle = { key: 'listed', label: 'Visible' }
  await mount()
  await state.toggleListed({ ...row('product'), fields: { listed: true, color: 'black' } }, false)
  mocks.app.locale = 'zh'
  await mocks.toast.mock.lastCall[1].undo()
  expect(mocks.saveDraft.mock.calls).toEqual([
    ['product', 'kk', { fields: { listed: false } }], ['product', 'kk', { fields: { listed: true } }],
  ])
})

it('puts the switch back and says why when the save of a list switch fails (ToggleSwitch keeps its own value, the optimistic map is what it shows)', async () => {
  mocks.template = 'product'
  mocks.toggle = { key: 'listed', label: 'Visible' }
  await mount()
  const product = { ...row('product'), fields: { listed: true } }
  mocks.saveDraft.mockRejectedValueOnce(new Error('Нет связи'))
  const pending = state.toggleListed(product, false)
  expect(state.listed(product)).toBe(false) // shown at once
  await pending
  expect(state.listed(product)).toBe(true) // and back after the failure
  expect(mocks.toast).not.toHaveBeenCalled() // no «Сохранено» toast for a failed save
})

it('does nothing when the switch reports the value it already has (a repeated event)', async () => {
  mocks.template = 'product'
  mocks.toggle = { key: 'listed', label: 'Visible' }
  await mount()
  await state.toggleListed({ ...row('product'), fields: { listed: true } }, true)
  expect(mocks.saveDraft).not.toHaveBeenCalled()
})

it('keeps the mobile page guidance short while retaining the complete desktop guidance, and the main action in the header (was in mobileEditorLayout.test.js)', async () => {
  View.render = realRender
  const m = await mountWithPrimeVue(View)
  await settleOverlays()
  const root = m.root
  const compact = root.querySelector('.page-intro-compact').textContent
  const full = root.querySelector('.page-intro-full').textContent
  expect(compact).toContain(onLang('kk'))
  expect(compact.length).toBeLessThan(full.length)
  expect(full).toContain(t('pages.sub_switch_hint'))
  expect(root.querySelector('.page-h .actions button.act-main').textContent).toContain(t('pages.new_page'))
  m.unmount()
})

for (const width of [375, 320]) {
  it(`shows a card per page, not a table, on a phone ${width} px wide (AdaptiveTable)`, async () => {
    vp.phone = true
    window.innerWidth = width
    View.render = realRender
    const m = await mountWithPrimeVue(View)
    await settleOverlays()
    expect(m.root.querySelector('table')).toBeNull()
    const cards = m.root.querySelectorAll('.at-card')
    expect(cards).toHaveLength(2)
    expect(cards[0].querySelector('.row-more').getAttribute('aria-label')).toBe(t('pages.row_actions', { title: 'home' }))
    expect(cards[0].querySelector('a[href]')).not.toBeNull()
    m.unmount()
  })
}

it('a table row on a desktop: the page name is a link, the actions button has an accessible name, the language chips are links', async () => {
  View.render = realRender
  const m = await mountWithPrimeVue(View)
  await settleOverlays()
  expect(m.root.querySelectorAll('tbody tr')).toHaveLength(2)
  expect(m.root.querySelector('.at-card')).toBeNull()
  expect(m.root.querySelector('tbody .row-more').getAttribute('aria-haspopup')).toBe('menu')
  expect(m.root.querySelectorAll('tbody tr:first-child a.lc')).toHaveLength(2)
  m.unmount()
})

it('picking the filter value that is already chosen again does nothing: no address change, nothing remembered; a new value does both', async () => {
  await mount()
  mocks.replace.mockClear()
  sessionStorage.clear()
  state.setTpl('')
  state.setStatus('')
  state.setTr('')
  expect(mocks.replace).not.toHaveBeenCalled()
  expect(sessionStorage.length).toBe(0)
  state.setTpl('page')
  expect(mocks.replace).toHaveBeenCalledTimes(1)
  expect(mocks.replace).toHaveBeenCalledWith({ path: '/pages', query: { template: 'page' } })
  state.setTpl('page')
  expect(mocks.replace).toHaveBeenCalledTimes(1)
  sessionStorage.clear()
  state.setStatus('draft')
  expect(JSON.parse(sessionStorage.getItem('itk-admin:pages-view')).status).toBe('draft')
  sessionStorage.clear()
  state.setStatus('draft')
  expect(sessionStorage.length).toBe(0)
})
