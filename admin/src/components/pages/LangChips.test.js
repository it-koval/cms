// @vitest-environment jsdom
import { h } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import PageChips from './LangChips.vue'
import CollectionChips from '@/components/collections/LangChips.vue'
import { setLanguages } from '@/utils/locales.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'

const mocks = vi.hoisted(() => ({ push: vi.fn(), app: { locale: 'ru', languages: { main: 'ru', list: ['ru', 'kk', 'tr', 'zh', 'en'].map((code) => ({ code, name: code })) } } }))
vi.mock('@/stores/app.js', () => ({ app: mocks.app }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push }),
  RouterLink: { props: ['to'], render() { return h('a', { href: this.to }, this.$slots.default?.()) } },
}))
let mounted, host
const row = { id: 'one', title: 'Название', locales: { ru: { status: 'published' }, kk: null, tr: { status: 'draft' }, zh: null, en: { status: 'published', changed: true, changes: 2 } } }
// the real components with PrimeVue installed as in the app (the Tag of a chip needs it); the router is the stub of the test helper
async function mount(component, props) {
  mounted = await mountWithPrimeVue(component, { props })
  host = mounted.root
}
beforeEach(() => { vi.clearAllMocks(); setLanguages(mocks.app.languages) })
afterEach(() => { mounted?.unmount(); mounted = null })

it('gives every page language a direct version link and an accessible missing status', async () => {
  await mount(PageChips, { page: row, to: '/pages/one' })
  const links = [...host.querySelectorAll('a')]
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['ru', 'kk', 'tr', 'zh', 'en'].map((code) => `/pages/one?lang=${code}`))
  expect(links[1].classList.contains('missing')).toBe(true)
  expect(links[1].getAttribute('aria-label')).toBeTruthy()
  expect(host.querySelector('select')).toBeNull()
})

it('keeps every collection version one click away, including on the narrow layout', async () => {
  await mount(CollectionChips, { cfg: { key: 'team', titleField: 'title', tabs: [] }, row })
  expect([...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['ru', 'kk', 'tr', 'zh', 'en'].map((code) => `/collections/team/one?lang=${code}`))
  expect(host.querySelector('select')).toBeNull()
})

it('keeps collection version statuses readable without navigation controls during card reordering', async () => {
  await mount(CollectionChips, { cfg: { key: 'team', titleField: 'title', tabs: [] }, row, interactive: false })
  expect(host.querySelectorAll('a,select,button')).toHaveLength(0)
  expect(host.querySelectorAll('.lc')).toHaveLength(5)
  expect(host.textContent).toContain('RU')
  expect(host.querySelector('.lc.missing')).not.toBeNull()
})
