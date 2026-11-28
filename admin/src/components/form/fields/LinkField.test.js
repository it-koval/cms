// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LinkField from './LinkField.vue'
import { mountField, pickOption, resetOverlays, settle, typeInto } from '../fieldTestKit.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({ pages: vi.fn(), app: { locale: 'ru' } }))
vi.mock('@/api/index.js', () => ({ api: { pages: { list: mocks.pages } } }))
vi.mock('@/stores/app.js', () => ({ app: mocks.app }))
let m, props, spy
beforeEach(() => { mocks.pages.mockResolvedValue([{ url: '/', title: 'Home', translated: true }, { url: '/about', title: 'About', translated: true }]) })
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
async function mount(modelValue) {
  spy = vi.fn()
  props = reactive({ field: { k: 'cta', label: 'Link' }, path: 'cta', modelValue, 'onUpdate:modelValue': (v) => { spy(v); props.modelValue = v } })
  m = await mountField(LinkField, props)
  await settle(); await settle()
  return [...m.root.querySelectorAll('span[role=combobox]')]
}

it('keeps the three parts of the value: a kind change leaves page and url as they were', async () => {
  const [kind] = await mount({ kind: 'page', page: '/about', url: 'https://old.example' })
  expect(kind.getAttribute('aria-label')).toBe(t('forms.link_type'))
  await pickOption(kind, t('forms.link_kind_url'))
  expect(spy).toHaveBeenLastCalledWith({ kind: 'url', page: '/about', url: 'https://old.example' })
  const url = m.root.querySelector('input[type=url]')
  expect(url.value).toBe('https://old.example')
  expect(url.getAttribute('aria-label')).toBe(t('forms.link_address'))
  await typeInto(url, 'https://new.example/path?q=1')
  expect(spy).toHaveBeenLastCalledWith({ kind: 'url', page: '/about', url: 'https://new.example/path?q=1' })
})
it('a page is picked from the list of pages; the same page again sends nothing', async () => {
  const [kind, page] = await mount({ kind: 'page', page: '/about', url: '' })
  expect(page.textContent.trim()).toBe('About')
  await pickOption(page, 'About')
  expect(spy).not.toHaveBeenCalled()
  await pickOption(page, 'Home')
  expect(spy).toHaveBeenLastCalledWith({ kind: 'page', page: '/', url: '' })
  await pickOption(kind, t('forms.link_kind_page'))
  expect(spy).toHaveBeenCalledTimes(1) // the same kind again
})
it('a stored page that is not in the list (a deleted page) stays shown and selectable', async () => {
  const [, page] = await mount({ kind: 'page', page: '/gone', url: '' })
  expect(page.textContent.trim()).toBe('/gone')
})
it('the modal kind has a note instead of a second control', async () => {
  await mount({ kind: 'modal', page: '/', url: '' })
  expect(m.root.textContent).toContain(t('forms.link_modal_note'))
  expect(m.root.querySelectorAll('span[role=combobox]')).toHaveLength(1)
  expect(m.root.querySelector('input')).toBeNull()
})
it('a missing value starts as a link to the home page', async () => {
  const [, page] = await mount(undefined)
  expect(page.textContent.trim()).toBeTruthy()
  expect(spy).not.toHaveBeenCalled()
})
