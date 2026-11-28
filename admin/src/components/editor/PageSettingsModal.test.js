// @vitest-environment jsdom
import { createApp, h } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { EDITOR_KEY } from './editorState.js'
import Modal from './PageSettingsModal.vue'
import { loadSchema } from '@/schema/registry.js'

const confirm = vi.hoisted(() => vi.fn())
vi.mock('@/components/ui/useConfirm.js', () => ({ useConfirm: () => confirm }))

let app
async function mount(saveMeta, { page: extra = {}, pages = [] } = {}) {
  confirm.mockReset()
  Modal.render = () => null
  const page = { id: 'page-1', title: 'Acerca', url: '/about', template: '', parentId: null, seo: {}, ...extra }
  app = createApp({ render: () => h(Modal, { open: true }) })
  app.provide(EDITOR_KEY, { page, pages, pageId: 'page-1', locale: 'ru', saveMeta })
  app.mount(document.createElement('div'))
  return app._instance.subTree.component.setupState
}
afterEach(() => app?.unmount())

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
