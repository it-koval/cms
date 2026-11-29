// @vitest-environment jsdom
import { h, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PageSettingsDialog from './PageSettingsDialog.vue'
import { makeDb } from '@/mock/fixtures.js'
import { loadSchema } from '@/schema/registry.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 60000 })
const mocks = vi.hoisted(() => ({ update: vi.fn(), list: vi.fn(), confirm: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { pages: { update: mocks.update }, media: { list: mocks.list }, site: { currentSiteSync: () => ({ key: 'demo', name: 'Demo', domain: 'example.com' }) } } }))

vi.mock('@/components/ui/useConfirm.js', async (importOriginal) => ({ ...(await importOriginal()), useConfirm: () => mocks.confirm }))

let mounted
let saved
const PAGE = { id: 'p1', title: 'About', url: '/about', parentId: null, template: 'default', locale: 'ru', translated: true, published: false, seo: { title: 'Old title', description: 'Old description', ogImage: '/uploads/a.jpg' } }

beforeEach(() => {
  loadSchema({
    pageFields: [
      { k: 'title', t: 'text', label: 'Page title', max: 70, req: true },
      { k: 'url', t: 'text', label: 'Page address', max: 80, req: true, help: 'Starts with a slash.' },
      { k: 'seo.title', t: 'text', label: 'Title in search', max: 70 },
      { k: 'seo.description', t: 'textarea', label: 'Description in search', max: 160, rows: 3 },
      { k: 'seo.ogImage', t: 'text', label: 'Image for social networks', help: 'Shown when a link is shared.' },
    ],
    templates: [{ key: 'default', name: 'Page', parents: 'any' }],
  })
  mocks.update.mockReset().mockImplementation(async (id, locale, patch) => ({ ...PAGE, ...patch }))
  mocks.list.mockResolvedValue({ items: [], total: 0, page: 1, perPage: 25 })
  mocks.confirm.mockReset()
  saved = vi.fn()
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

async function mount(page = PAGE) {
  const open = ref(true)
  mounted = await mountWithPrimeVue({ render: () => h(PageSettingsDialog, { open: open.value, page, pages: [page], 'onUpdate:open': (v) => { open.value = v }, onSaved: saved }) }, { overlays: true })
  await settle()
}
const el = (id) => document.getElementById(id)
async function type(id, value) {
  const input = el(id)
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
}
const submit = () => el('ps-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

describe('saving the settings of a page from the list', () => {
  it('saves a long search title and sends only the keys that changed', async () => {
    await mount()
    await type('ps-st', 'x'.repeat(80))
    await type('ps-url', '/about-us')
    expect(el('ps-st-w')).not.toBeNull()
    submit()
    await settle()
    expect(mocks.update).toHaveBeenCalledTimes(1)
    const [id, locale, patch] = mocks.update.mock.calls[0]
    expect([id, locale]).toEqual(['p1', 'ru'])
    expect(patch.seo).toEqual({ title: 'x'.repeat(80) })
    expect(patch.url).toBe('/about-us')
    expect(saved).toHaveBeenCalledTimes(1)
  })

  it('sends no seo at all when only the address changed', async () => {
    await mount()
    await type('ps-url', '/about-us')
    submit()
    await settle()
    expect(mocks.update).toHaveBeenCalledTimes(1)
    expect(mocks.update.mock.calls[0][2]).not.toHaveProperty('seo')
  })

  it('sends an empty image when the picture was removed', async () => {
    await mount()
    el('ps-og-rm').click()
    await settle()
    submit()
    await settle()
    expect(mocks.update.mock.calls[0][2].seo).toEqual({ ogImage: '' })
  })

  it('does not save an empty title and does not save a title of 71 characters', async () => {
    await mount()
    await type('ps-title', '')
    submit()
    await settle()
    expect(mocks.update).not.toHaveBeenCalled()
    await type('ps-title', 'x'.repeat(71))
    submit()
    await settle()
    expect(mocks.update).not.toHaveBeenCalled()
    await type('ps-title', 'x'.repeat(70))
    submit()
    await settle()
    expect(mocks.update).toHaveBeenCalledTimes(1)
  })

  it('sends one request for a double press of «Save»', async () => {
    let finish
    mocks.update.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    await mount()
    await type('ps-url', '/about-us')
    submit()
    submit()
    await settle()
    expect(mocks.update).toHaveBeenCalledTimes(1)
    finish({ ...PAGE })
    await settle()
  })

  it('keeps the long text while the person types and does not block on the advice', async () => {
    await mount()
    await type('ps-sd', 'd'.repeat(300))
    expect(el('ps-sd').getAttribute('aria-invalid')).not.toBe('true')
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    submit()
    await settle()
    expect(mocks.update.mock.calls[0][2].seo).toEqual({ description: 'd'.repeat(300) })
  })

  it('holds the busy guard while template-loss confirmation waits and releases it after refusal', async () => {
    loadSchema({ ...makeDb().schema, templates: [
      { key: 'default', name: 'Original', fields: [{ k: 'note', t: 'text', label: 'Note' }], parents: 'any', sections: 'all' },
      { key: 'other', name: 'Other', fields: [], parents: 'any', sections: 'all' },
    ] })
    await mount({ ...PAGE, fields: { note: 'Keep this text' } })
    document.getElementById('ps-tpl').click()
    await settle()
    ;[...document.querySelectorAll('[role=option]')].find((el) => el.textContent.includes('Other')).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    await settle()
    let resolve
    mocks.confirm.mockImplementationOnce(() => new Promise((done) => { resolve = done }))
    submit(); submit()
    await settle()
    expect(mocks.confirm).toHaveBeenCalledTimes(1)
    expect(mocks.update).not.toHaveBeenCalled()
    resolve(false)
    await settle()
    mocks.confirm.mockResolvedValueOnce(false)
    submit(); await settle()
    expect(mocks.confirm).toHaveBeenCalledTimes(2)
    expect(mocks.update).not.toHaveBeenCalled()
  })
})
