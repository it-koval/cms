// @vitest-environment jsdom
import { createApp, h, provide } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { EDITOR_KEY } from './editorState.js'
import Modal from './PageSettingsModal.vue'
import { loadSchema } from '@/schema/registry.js'
import { makeDb } from '@/mock/fixtures.js'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'

const confirm = vi.hoisted(() => vi.fn())
vi.mock('@/components/ui/useConfirm.js', async (importOriginal) => ({ ...(await importOriginal()), useConfirm: () => confirm }))

const originalModalRender = Modal.render
let app, rendered
async function mount(saveMeta, { page: extra = {}, pages = [] } = {}) {
  app?.unmount()
  confirm.mockReset()
  Modal.render = () => null
  const page = { id: 'page-1', title: 'Acerca', url: '/about', template: '', parentId: null, seo: {}, ...extra }
  app = createApp({ render: () => h(Modal, { open: true }) })
  app.provide(EDITOR_KEY, { page, pages, pageId: 'page-1', locale: 'ru', saveMeta })
  app.mount(document.createElement('div'))
  return app._instance.subTree.component.setupState
}
afterEach(async () => { app?.unmount(); app = null; rendered?.unmount(); rendered = null; Modal.render = originalModalRender; await resetAll() })

it('asks before leaving with changed SEO and keeps the input when the editor stays', async () => {
  const modal = await mount(vi.fn())
  expect(await modal.mayLeave()).toBe(true)
  modal.model.seo.description = 'New description'
  confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  expect(await modal.mayLeave()).toBe(false)
  expect(modal.model.seo.description).toBe('New description')
  expect(await modal.mayLeave()).toBe(true)
})

it('blocks navigation during a settings save and protects the input after the request fails', async () => {
  let fail
  const modal = await mount(() => new Promise((_resolve, reject) => { fail = reject }))
  modal.model.seo.description = 'Unsaved SEO'
  const pending = modal.submit()
  expect(await modal.mayLeave()).toBe(false)
  expect(confirm).not.toHaveBeenCalled()
  fail(new Error('Cannot save'))
  await pending
  confirm.mockResolvedValueOnce(false)
  expect(await modal.mayLeave()).toBe(false)
  expect(modal.model.seo.description).toBe('Unsaved SEO')
  expect(modal.err).toBe('Cannot save')
})

it('names the saved parent in the «Place inside page» select even when it is not a choice (the home page), instead of a blank (round 2, item 5)', async () => {
  loadSchema({ templates: [{ key: 'home', name: 'Home', root: true, parents: null }, { key: 'default', name: 'Page', parents: 'any' }] }) // the home page is never a choice of the select
  const home = { id: 'h', title: 'Главная', template: 'home', parentId: null, url: '/' }
  const modal = await mount(vi.fn(), { page: { template: 'default', parentId: 'h' }, pages: [home] })
  expect(modal.parentOpts).toContainEqual(['h', 'Главная'])
  expect(modal.model.parentId).toBe('h')
})

it('a top-level page keeps the «None: top-level page» option selected and adds no extra option', async () => {
  const modal = await mount(vi.fn(), { page: { template: 'default', parentId: null }, pages: [] })
  expect(modal.parentOpts.map(([v]) => v)).toEqual([''])
  expect(modal.model.parentId).toBe('')
})

async function mountRendered(ed) {
  const Wrapper = { setup() { provide(EDITOR_KEY, ed); return () => h(Modal, { open: true }) } }
  rendered = await mountWithPrimeVue(Wrapper, { overlays: true })
  await settle()
}

it('shows the saved social image and sends only changed SEO keys through the real settings controls', async () => {
  Modal.render = originalModalRender
  loadSchema(makeDb().schema)
  const saveMeta = vi.fn().mockResolvedValue(undefined)
  const page = { id: 'page-1', title: 'About', url: '/about', template: 'default', parentId: null, seo: { title: 'Search title', description: 'Description', ogImage: 'https://example.test/social.jpg', canonical: '/canonical' } }
  const ed = { page, pages: [page], pageId: page.id, locale: 'ru', saveMeta }
  await mountRendered(ed)
  expect(document.querySelector('.seof-path')?.getAttribute('title')).toBe(page.seo.ogImage)
  const title = document.getElementById('pgsseo-st')
  title.value = 'Changed search title'; title.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
  ;[...document.querySelectorAll('.p-dialog-footer button')].find((b) => b.textContent.includes(t('editor.save'))).click()
  await settle()
  expect(saveMeta).toHaveBeenCalledTimes(1)
  expect(saveMeta.mock.calls[0][0].seo).toEqual({ title: 'Changed search title' })
})

it('omits unchanged SEO keys from saveMeta when another setting changes', async () => {
  Modal.render = originalModalRender
  loadSchema(makeDb().schema)
  const saveMeta = vi.fn().mockResolvedValue(undefined)
  const page = { id: 'page-1', title: 'About', url: '/about', template: 'default', parentId: null, seo: { title: 'Search title', description: 'Description', ogImage: '/social.jpg' } }
  await mountRendered({ page, pages: [page], pageId: page.id, locale: 'ru', saveMeta })
  const title = document.getElementById('pgs_title')
  title.value = 'New page title'; title.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
  ;[...document.querySelectorAll('.p-dialog-footer button')].find((b) => b.textContent.includes(t('editor.save'))).click()
  await settle()
  expect(saveMeta.mock.calls[0][0].seo).toEqual({})
})

it('carries the social image of the page in its model and shows it', async () => {
  const modal = await mount(vi.fn(), { page: { template: 'default', seo: { title: 'T', description: 'D', ogImage: '/uploads/og.jpg' } } })
  expect(modal.model.seo).toEqual({ title: 'T', description: 'D', ogImage: '/uploads/og.jpg' })
  const empty = await mount(vi.fn(), { page: { template: 'default', seo: { title: 'T' } } })
  expect(empty.model.seo).toEqual({ title: 'T', description: '', ogImage: '' })
})

it('sends only the SEO keys that changed to saveMeta, and none when nothing about SEO changed', async () => {
  const saveMeta = vi.fn().mockResolvedValue(undefined)
  const modal = await mount(saveMeta, { page: { template: 'default', seo: { title: 'T', description: 'D', ogImage: '/uploads/og.jpg' } } })
  modal.model.title = 'Acerca de'
  await modal.submit()
  expect(saveMeta.mock.calls[0][0].seo).toEqual({})

  modal.model.seo = { ...modal.model.seo, ogImage: '', description: 'D2' }
  await modal.submit()
  expect(saveMeta.mock.calls[1][0].seo).toEqual({ description: 'D2', ogImage: '' })
})
