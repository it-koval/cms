// @vitest-environment jsdom
// MediaDrawer (SPEC 4.8.3): Drawer on the layer coordinator, InputGroup for the alt, Select of the folder, links as Button, Messages, confirmation of a delete over the card.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import MediaDrawer from './MediaDrawer.vue'
import { readFileSync } from 'node:fs'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })
const mocks = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn(), error: vi.fn(), show: vi.fn(), can: true }))
vi.mock('@/api/index.js', () => ({ api: { media: mocks } }))
vi.mock('@/stores/app.js', () => ({ can: () => mocks.can }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))
vi.mock('vue-router', () => ({ onBeforeRouteLeave: vi.fn(), RouterLink: { props: ['to'], render() { return h('a', { href: this.to }, this.$slots.default?.()) } } }))
vi.mock('./ImageEditorDialog.vue', () => ({ default: { props: ['open'], render() { return h('i', { 'data-editor': String(this.open) }) } } }))

const primeCss = readFileSync('src/styles/prime.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const photo = { id: 'm1', name: 'cat.jpg', src: '/cat.jpg', type: 'img', w: 800, h: 600, kb: 12, alt: 'A cat', folderId: 'f2', focal: null, crops: {} }
const folders = [{ id: 'f1', parentId: null, name: 'One' }, { id: 'f2', parentId: 'f1', name: 'Two' }]
let mounted, events
beforeEach(() => { vi.clearAllMocks(); mocks.can = true; mocks.update.mockImplementation(async (id, patch) => ({ ...photo, ...patch })); mocks.remove.mockResolvedValue({}) })
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
async function mount(props = {}) {
  events = { close: vi.fn(), changed: vi.fn(), deleted: vi.fn(), retry: vi.fn() }
  mounted = await mountWithPrimeVue(MediaDrawer, {
    props: { item: photo, usage: [], folders, onClose: events.close, onChanged: events.changed, onDeleted: events.deleted, 'onRetry-usage': events.retry, ...props },
    overlays: true,
  })
  await settle()
}
const drawer = () => document.querySelector('.p-drawer')
const footerButton = (text) => [...document.querySelectorAll('.p-drawer-footer button, .p-drawer-footer a')].find((b) => b.textContent.trim() === text)
const choose = (row) => row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))

describe('the card', () => {
  it('the layout rules of the card (prime.css) point at nodes that exist: the class of the Drawer root, its content and footer', async () => {
    await mount()
    const selectors = [...primeCss.matchAll(/(\.p-drawer\.md-drawer[^{,]*)\{/g)].map((m) => m[1].trim())
    expect(selectors).toEqual(['.p-drawer.md-drawer .p-drawer-content', '.p-drawer.md-drawer .p-drawer-footer'])
    for (const sel of selectors) expect(document.querySelector(sel), sel).not.toBeNull()
    expect(document.querySelectorAll('.p-drawer.md-drawer')).toHaveLength(1) // the neighbouring case: one root, no other drawer is styled
  })

  it('a Drawer from the right with the title, a native preview image with the alt, the name and the size', async () => {
    await mount()
    expect(document.querySelector('.p-drawer-mask').classList.contains('p-drawer-right')).toBe(true)
    expect(drawer()).not.toBeNull()
    expect(document.querySelector('.p-drawer-title').textContent).toBe(t('forms.photo'))
    const img = document.querySelector('.md-img')
    expect(img.tagName).toBe('IMG')
    expect(img.getAttribute('alt')).toBe('A cat')
    expect(document.querySelector('.md-name').textContent).toBe('cat.jpg')
  })

  it('a PDF is a Tag «PDF» instead of an image, with no alt, no framing', async () => {
    await mount({ item: { id: 'p', name: 'a.pdf', type: 'pdf', kb: 1, folderId: null } })
    expect(document.querySelector('.md-pdf.p-tag').textContent).toContain('PDF')
    expect(document.querySelector('#md-alt')).toBeNull()
    expect(document.querySelector('.md-frames')).toBeNull()
  })

  it('the download is a real link with the file name; delete is a danger button on the left', async () => {
    await mount()
    const link = footerButton(t('forms.drawer_download'))
    expect(link.tagName).toBe('A')
    expect(link.getAttribute('href')).toBe('/cat.jpg')
    expect(link.getAttribute('download')).toBe('cat.jpg')
    expect(footerButton(t('forms.delete')).classList.contains('p-button-danger')).toBe(true)
  })
})

describe('the alt text', () => {
  const field = () => document.querySelector('#md-alt')
  const type = (v) => { field().value = v; field().dispatchEvent(new Event('input', { bubbles: true })) }
  const saveButton = () => [...document.querySelectorAll('.md-alt .p-button')].find((b) => b.textContent.trim() === t('forms.save'))

  it('the save button wakes up when the text changes; Enter in the field saves it too (PATCH { alt })', async () => {
    await mount()
    expect(saveButton().disabled).toBe(true)
    type('A black cat')
    await settle()
    expect(saveButton().disabled).toBe(false)
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledWith('m1', { alt: 'A black cat' }))
    await vi.waitFor(() => expect(events.changed).toHaveBeenCalledTimes(1))
    expect(mocks.show).toHaveBeenCalledWith(t('forms.drawer_alt_saved'))
  })

  it('without the right to edit the field is read-only and there is no save button', async () => {
    mocks.can = false
    await mount()
    expect(field().readOnly).toBe(true)
    expect(saveButton()).toBeUndefined()
  })
})

describe('the folder', () => {
  const open = async () => { document.querySelector('#md-folder_l').closest('.field').querySelector('.p-select').click(); await settle() }
  const rows = () => [...document.querySelectorAll('.p-select-option')]

  it('the list shows «Без папки» for the value empty string through the #value slot (not a blank), with the tree order and dashes', async () => {
    await mount({ item: { ...photo, folderId: null } })
    expect(document.querySelector('.md-alt .p-select-label').textContent.trim()).toBe(t('forms.no_folder'))
    await open()
    expect(rows().map((r) => r.textContent.trim())).toEqual([t('forms.no_folder'), 'One', '— Two'])
  })

  it('a pick of another folder saves it (PATCH { folderId }); «Без папки» sends null; a pick of the same one sends nothing', async () => {
    await mount()
    expect(document.querySelector('.md-alt .p-select-label').textContent.trim()).toBe('— Two')
    await open()
    choose(rows().find((r) => r.textContent.trim() === '— Two'))
    await settle()
    expect(mocks.update).not.toHaveBeenCalled()
    await open()
    choose(rows().find((r) => r.textContent.trim() === 'One'))
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledWith('m1', { folderId: 'f1' }))
    await settle()
    await open()
    choose(rows().find((r) => r.textContent.trim() === t('forms.no_folder')))
    await vi.waitFor(() => expect(mocks.update).toHaveBeenLastCalledWith('m1', { folderId: null }))
  })

  it('a failed move says why and puts the list back on the real folder', async () => {
    await mount()
    mocks.update.mockRejectedValueOnce(new Error('No room'))
    await open()
    choose(rows().find((r) => r.textContent.trim() === 'One'))
    await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith('No room'))
    await settle()
    expect(document.querySelector('.md-alt .p-select-label').textContent.trim()).toBe('— Two')
  })
})

describe('where it is used', () => {
  it('links are Buttons that stay real links; a used file shows the warning Message and the delete asks before it goes', async () => {
    await mount({ usage: [{ label: 'About', to: '/pages/1' }, { label: 'Home', to: '/pages/2' }] })
    const links = [...document.querySelectorAll('.md-used a')]
    expect(links.map((a) => [a.textContent.trim(), a.getAttribute('href')])).toEqual([['About', '/pages/1'], ['Home', '/pages/2']])
    expect(links.every((a) => a.classList.contains('p-button-link'))).toBe(true)
    expect(document.querySelector('.p-message-warn')).not.toBeNull()
  })

  it('a failed check is a Message with «Повторить» and the delete stays locked; a check in progress locks it too', async () => {
    await mount({ usage: null, usageError: true })
    expect(document.querySelector('.md-used .p-message-error[role=alert]')).not.toBeNull()
    expect(footerButton(t('forms.delete')).disabled).toBe(true)
    ;[...document.querySelectorAll('.md-used .p-message button')].find((b) => b.textContent.trim() === t('forms.retry')).click()
    expect(events.retry).toHaveBeenCalledTimes(1)
  })

  it('a check in progress locks the delete', async () => {
    await mount({ usage: null })
    expect(document.querySelector('.md-used [role=status]').textContent).toBe(t('forms.drawer_checking'))
    expect(footerButton(t('forms.delete')).disabled).toBe(true)
  })
})

describe('frames', () => {
  it('«Кадр и точка фокуса» opens the editor', async () => {
    await mount()
    expect(document.querySelector('[data-editor]').dataset.editor).toBe('false')
    ;[...document.querySelectorAll('.md-frames button')].find((b) => b.textContent.trim() === t('forms.drawer_frame_and_focal')).click()
    await settle()
    expect(document.querySelector('[data-editor]').dataset.editor).toBe('true')
  })
})

describe('layers: one Escape closes one layer (R1)', () => {
  it('Escape closes the card (the alt is saved first); the close button does the same', async () => {
    await mount()
    const event = pressEscape()
    expect(event.defaultPrevented).toBe(true)
    await vi.waitFor(() => expect(events.close).toHaveBeenCalledTimes(1))
    footerButton(t('forms.close')).click()
    await vi.waitFor(() => expect(events.close).toHaveBeenCalledTimes(2))
  })

  it('a confirmation of a delete above the card: the first Escape closes only the confirmation, the card stays with the typed alt; the second closes the card', async () => {
    await mount()
    const field = document.querySelector('#md-alt')
    field.value = 'Typed but not saved'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await settle()
    footerButton(t('forms.delete')).click()
    await settle()
    expect(document.querySelector('.p-confirmdialog')).not.toBeNull()
    pressEscape()
    await settle()
    expect(document.querySelector('.p-confirmdialog')).toBeNull()
    expect(events.close).not.toHaveBeenCalled()
    expect(mocks.remove).not.toHaveBeenCalled()
    expect(document.querySelector('#md-alt').value).toBe('Typed but not saved')
    pressEscape()
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledWith('m1', { alt: 'Typed but not saved' })) // closing saves the alt first
    await vi.waitFor(() => expect(events.close).toHaveBeenCalledTimes(1))
  })

  it('delete: the confirmation has its focus on «Отмена»; «Удалить» removes the file and tells the screen', async () => {
    await mount()
    footerButton(t('forms.delete')).click()
    await settle()
    expect(document.activeElement.textContent.trim()).toBe(t('ui.cancel'))
    ;[...document.querySelectorAll('.p-confirmdialog .p-dialog-footer button, .p-dialog-footer button')].find((b) => b.textContent.trim() === t('forms.delete')).click()
    await vi.waitFor(() => expect(mocks.remove).toHaveBeenCalledWith('m1'))
    await vi.waitFor(() => expect(events.deleted).toHaveBeenCalledWith('m1'))
  })
})
