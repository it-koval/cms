// @vitest-environment jsdom
// The chain that was mixed after stage 2 (SPEC 4.6, brief of stage 4): «⋯» of a row (ActionMenu) → «Удалить» → the confirmation (AppOverlays).
// One Escape closes the confirmation and the focus returns to the «⋯» of the row, not to <body>.
import { h } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import View from './PagesView.vue'
import { setLanguages } from '@/utils/locales.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })
const mocks = vi.hoisted(() => ({ list: vi.fn(), remove: vi.fn(), push: vi.fn() }))
vi.mock('@/stores/app.js', async () => {
  const app = (await import('vue')).reactive({ locale: 'ru', languages: { main: 'ru', list: [{ code: 'ru' }] }, siteInfo: { domain: 'test' }, user: null })
  return { app, can: () => true }
})
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }), useRouter: () => ({ push: mocks.push, replace: vi.fn() }),
  RouterLink: { props: ['to'], render() { return h('a', { href: typeof this.to === 'string' ? this.to : this.to.path }, this.$slots.default?.()) } },
}))
vi.mock('@/api/index.js', () => ({ api: { pages: { list: mocks.list, remove: mocks.remove } }, isConflict: () => false }))

let mounted
const page = (id, extra = {}) => ({ id, title: id, url: `/${id}`, template: 'page', parentId: null, locale: 'ru', translated: true, status: 'published', changed: false, fields: {}, locales: { ru: { status: 'published', published: true } }, ...extra })
beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  setLanguages({ main: 'ru', list: [{ code: 'ru' }] })
  mocks.list.mockResolvedValue([page('home', { template: 'home' }), page('about')])
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

async function open(phone) {
  vp.phone = phone
  mounted = await mountWithPrimeVue(View, { overlays: true })
  await settle()
  const more = document.querySelector(phone ? '.at-card:nth-child(2) .row-more' : 'tbody tr:nth-child(2) .row-more')
  more.focus()
  more.click()
  await settle()
  return more
}
const choose = async (label) => {
  const link = [...document.querySelectorAll('.p-menu-item-link')].find((a) => a.textContent.includes(label))
  link.click()
  await settle()
}

describe.each([['desktop', false], ['phone', true]])('%s', (_name, phone) => {
  it('«⋯» → «Удалить» → the confirmation: one Escape closes only the confirmation and the focus is on «⋯» of the row', async () => {
    const more = await open(phone)
    expect(more.getAttribute('aria-expanded')).toBe('true')
    await choose(t('pages.delete'))
    const dialog = () => document.querySelector('.p-confirmdialog')
    expect(dialog()).not.toBeNull()
    expect(document.querySelector('.p-menu-overlay')).toBeNull() // the menu is closed, the old sheet is not left behind
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(dialog()).toBeNull()
    expect(mocks.remove).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(more)
  })

  it('confirming deletes the page', async () => {
    await open(phone)
    await choose(t('pages.delete'))
    const accept = document.querySelector('.p-confirmdialog .p-confirmdialog-accept-button, .p-confirmdialog .p-button:not(.p-button-secondary):not(.p-button-text)')
    accept.click()
    await settle()
    expect(mocks.remove).toHaveBeenCalledWith('about')
  })
})
