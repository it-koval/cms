// @vitest-environment jsdom
import { h, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PageSeoFields from './PageSeoFields.vue'
import { t } from '@/i18n/index.js'
import { vp } from '@/utils/viewport.js'
import { PAGE_FIELDS } from '@/schema/pages.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { makeLower, pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 60000 })
const mocks = vi.hoisted(() => ({ list: vi.fn(), upload: vi.fn(), error: vi.fn(), show: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { media: mocks } }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))

const media = (id) => ({ id: String(id), src: `/uploads/photo-${id}.jpg`, alt: `Alt ${id}`, name: `Photo ${id}`, kb: 10 })
let mounted
let value
let updates

beforeEach(() => {
  vp.touch = false
  PAGE_FIELDS.splice(0, PAGE_FIELDS.length,
    { k: 'seo.title', t: 'text', label: 'Title in search', max: 70 },
    { k: 'seo.description', t: 'textarea', label: 'Description in search', max: 160, rows: 3 },
    { k: 'seo.ogImage', t: 'text', label: 'Image for social networks', help: 'Shown when a link is shared.' })
  mocks.list.mockResolvedValue({ items: [media(1), media(2)], total: 2, page: 1, perPage: 25 })
  value = ref({ title: '', description: '', ogImage: '' })
  updates = []
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

const fields = (props = {}) => h(PageSeoFields, {
  modelValue: value.value, idPrefix: 'x', titlePlaceholder: 'Page title', ...props,
  'onUpdate:modelValue': (v) => { updates.push(v); value.value = v },
})
async function mount(props) {
  mounted = await mountWithPrimeVue({ render: () => fields(props) })
  await settle()
}
const el = (id) => document.getElementById(id)
const pickerOpen = () => !!document.querySelector('.picker-dlg')
async function choosePhoto(n) {
  await vi.waitFor(() => expect(document.querySelectorAll('.mdi').length).toBe(2))
  document.querySelectorAll('.mdi')[n - 1].click()
  await settle()
}

describe('the length advice', () => {
  it('counts characters and warns only past 70 and 160', async () => {
    value.value = { title: '😀'.repeat(70), description: 'b'.repeat(160), ogImage: '' }
    await mount()
    expect(document.body.textContent).toContain('70 / 70')
    expect(document.body.textContent).toContain('160 / 160')
    expect(el('x-st-w')).toBeNull()
    expect(el('x-sd-w')).toBeNull()

    value.value = { title: '😀'.repeat(71), description: 'b'.repeat(161), ogImage: '' }
    await settle()
    expect(el('x-st-w').textContent).toContain(t('pages.seo_too_long', { max: 70 }))
    expect(el('x-sd-w').textContent).toContain(t('pages.seo_too_long', { max: 160 }))
    expect(document.querySelectorAll('.warn')).toHaveLength(2)
  })

  it('never marks a field invalid and points the field at the note', async () => {
    value.value = { title: 'a'.repeat(100), description: 'b'.repeat(300), ogImage: '' }
    await mount()
    for (const id of ['x-st', 'x-sd']) {
      expect(el(id).getAttribute('aria-invalid')).not.toBe('true')
      expect(el(id).getAttribute('aria-describedby').split(' ')).toEqual([`${id}-h`, `${id}-w`])
      expect(el(`${id}-h`)).not.toBeNull()
    }
    value.value = { title: 'short', description: 'short', ogImage: '' }
    await settle()
    expect(el('x-st').getAttribute('aria-describedby')).toBe('x-st-h')
  })

  it('reports typing as a new object with the other keys kept', async () => {
    value.value = { title: '', description: 'D', ogImage: '/uploads/a.jpg' }
    await mount()
    const input = el('x-st')
    input.value = 'New'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(updates.at(-1)).toEqual({ title: 'New', description: 'D', ogImage: '/uploads/a.jpg' })
    expect(el('x-st').getAttribute('placeholder')).toBe('Page title')
  })
})

describe('the image for social networks', () => {
  it('offers only «Choose» while there is no image', async () => {
    await mount()
    expect(el('x-og').textContent).toContain(t('forms.image_choose'))
    expect(el('x-og-rm')).toBeNull()
    expect(document.querySelector('.seof-og img')).toBeNull()
  })

  it.each([false, true])('picks the exact library src and restores action focus (touch: %s)', async (touch) => {
    vp.touch = touch
    await mount()
    if (!touch) el('x-og').focus()
    el('x-og').click()
    await settle()
    expect(pickerOpen()).toBe(true)
    await choosePhoto(2)
    expect(updates.at(-1)).toEqual({ title: '', description: '', ogImage: '/uploads/photo-2.jpg' })
    expect(el('x-og').textContent).toContain(t('forms.image_replace'))
    expect(document.activeElement).toBe(el('x-og'))
    expect(document.querySelector('.seof-path').textContent).toBe('/uploads/photo-2.jpg')
    expect(document.querySelector('.seof-path').getAttribute('title')).toBe('/uploads/photo-2.jpg')
    expect(document.querySelector('.seof-path').parentElement).toBe(document.querySelector('.seof-og'))
    el('x-og-rm').click()
    await settle()
    expect(updates.at(-1)).toEqual({ title: '', description: '', ogImage: '' })
    expect(document.activeElement).toBe(el('x-og'))
    expect(el('x-og-rm')).toBeNull()
  })

  it('removes the image with an empty value and puts focus on «Choose»', async () => {
    value.value = { title: '', description: '', ogImage: '/uploads/a.jpg' }
    await mount()
    expect(el('x-og').textContent).toContain(t('forms.image_replace'))
    expect(el('x-og-rm').getAttribute('aria-label')).toBe(t('pages.seo_image_remove_label'))
    el('x-og-rm').click()
    await settle()
    expect(updates.at(-1).ogImage).toBe('')
    expect(el('x-og').textContent).toContain(t('forms.image_choose'))
    expect(el('x-og-rm')).toBeNull()
    expect(document.activeElement).toBe(el('x-og'))
  })

  it('ties the buttons to the label and the hint', async () => {
    value.value = { title: '', description: '', ogImage: '/uploads/a.jpg' }
    await mount()
    expect(el('x-og').getAttribute('aria-labelledby')).toBe('x-og-l x-og')
    expect(el('x-og').getAttribute('aria-describedby')).toBe('x-og-h')
    expect(el('x-og-rm').getAttribute('aria-describedby')).toBe('x-og-h')
    expect(el('x-og-rm').hasAttribute('aria-labelledby')).toBe(false)
    expect(el('x-og-l').textContent).toBe('Image for social networks')
    expect(el('x-og-h').textContent).toBe('Shown when a link is shared.')
  })

  it('swaps a picture that did not load for a placeholder of the same size', async () => {
    value.value = { title: '', description: '', ogImage: '/uploads/missing.jpg' }
    await mount()
    const img = document.querySelector('.seof-og img')
    expect(img).not.toBeNull()
    img.dispatchEvent(new Event('error'))
    await settle()
    expect(document.querySelector('.seof-og img')).toBeNull()
    expect(document.querySelector('.seof-og .ph .seof-broken')).not.toBeNull()
    expect(document.querySelector('.seof-path').textContent).toBe('/uploads/missing.jpg')
  })
})

describe('inside a window', () => {
  it('the first Escape closes the picker, the second the window, and the page stays locked while the window is open', async () => {
    const state = { open: ref(true) }
    const closeDialog = vi.fn()
    const Lower = makeLower('dialog', state, { onClose: closeDialog, content: () => [fields()] })
    mounted = await mountWithPrimeVue({ render: () => h(Lower) }, { overlays: true })
    await settle()
    el('x-og').click()
    await settle()
    expect(pickerOpen()).toBe(true)

    pressEscape()
    await settle()
    expect(pickerOpen()).toBe(false)
    expect(closeDialog).not.toHaveBeenCalled()
    expect(state.open.value).toBe(true)
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true)

    pressEscape()
    await settle()
    expect(closeDialog).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
    expect(document.querySelectorAll('[role=dialog]')).toHaveLength(0)
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
  })
})
