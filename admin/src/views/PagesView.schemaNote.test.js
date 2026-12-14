// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import PagesView from './PagesView.vue'
import PageEditor from '@/components/editor/PageEditor.vue'
import { t } from '@/i18n/index.js'
import { loadSchema } from '@/schema/registry.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { settle, resetAll } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'

const list = vi.hoisted(() => vi.fn(async () => []))
vi.mock('@/stores/app.js', () => ({
  app: { locale: 'en', languages: { main: 'en', list: [{ code: 'en' }] }, siteInfo: { domain: 'test' }, user: null },
  can: () => true,
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({}) }))
vi.mock('@/api/index.js', () => ({
  api: { pages: {
    list,
    getDraft: async () => ({
      translated: true, locales: {}, shell: { id: 'p1', template: 'page' }, published: null,
      page: { id: 'p1', title: 'Page', template: 'page', version: 'v1', fields: {}, sections: [] },
    }),
  } },
  isConflict: () => false, whileClosing: (run) => run(),
}))

const hero = { key: 'hero', name: 'Hero', group: 'first', fields: [] }
let mounted
afterEach(async () => {
  mounted?.unmount()
  localStorage.removeItem('itk-sb')
  loadSchema({})
  await resetAll()
})

async function mountPages(sections) {
  loadSchema({ sections })
  mounted = await mountWithPrimeVue(PagesView)
  await settle()
  return mounted.root
}

it.each([true, false])('shows the schema note when the schema has no sections (phone=%s)', async (phone) => {
  vp.phone = phone
  const root = await mountPages([])
  expect(root.querySelector('.page-h + .pg-schema-note + .pg-list')).not.toBeNull()
  expect(root.querySelector('.pg-schema-note').textContent).toContain(t('ui.no_sections_text'))
})

it('hides the note when the schema has sections', async () => {
  const root = await mountPages([hero])
  expect(root.querySelector('.pg-list')).not.toBeNull()
  expect(root.querySelector('.pg-schema-note')).toBeNull()
})

it('shows the note even when a page already exists', async () => {
  list.mockResolvedValueOnce([{
    id: 'p1', template: 'page', parentId: null, locale: 'en', translated: true, title: 'Existing page',
    url: '/existing', status: 'draft', fields: {}, locales: { en: { status: 'draft' } },
  }])
  const root = await mountPages([])
  expect(root.querySelector('.pg-list').textContent).toContain('Existing page')
  expect(root.querySelector('.pg-schema-note')).not.toBeNull()
})

it('hides the note while the list loads or failed', async () => {
  const pending = Promise.withResolvers()
  list.mockReturnValueOnce(pending.promise)
  const root = await mountPages([])
  expect(root.querySelector('[aria-busy="true"]')).not.toBeNull()
  expect(root.querySelector('.pg-schema-note')).toBeNull()
  pending.reject(new Error('List failed'))
  await settle()
  expect(root.querySelector('[role="alert"]').textContent).toContain('List failed')
  expect(root.querySelector('.pg-schema-note')).toBeNull()
  root.querySelector('.pg-retry').click()
  await settle()
  expect(root.querySelector('.pg-schema-note')).not.toBeNull()
})

it.each([
  { sections: [], text: 'ui.no_sections_text' },
  { sections: [hero], text: 'editor.empty_sections_text' },
])('shows $text on the empty editor canvas', async ({ sections, text }) => {
  loadSchema({ sections })
  mounted = await mountWithPrimeVue(PageEditor, { props: { pageId: 'p1', locale: 'en' } })
  await settle()
  const canvas = mounted.root.querySelector('.ed-empty')
  expect(canvas.querySelector('h3').textContent).toBe(t('editor.empty_sections_title'))
  expect(canvas.querySelector('p').textContent).toBe(t(text))
})

it('opens the note in the library with one tap from the phone canvas', async () => {
  vp.phone = true
  loadSchema({ sections: [] })
  mounted = await mountWithPrimeVue(PageEditor, { props: { pageId: 'p1', locale: 'en' } })
  await settle()
  mounted.root.querySelector('#endAdd').click()
  await settle()
  expect(document.querySelector('#sbBody .schema-empty-note').textContent).toContain(t('ui.no_sections_text'))
  expect(document.querySelector('.lib-tabs')).toBeNull()
})
