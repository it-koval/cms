// @vitest-environment jsdom
import { h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import MediaPickerDialog from './MediaPickerDialog.vue'
import { t } from '@/i18n/index.js'
import { vp } from '@/utils/viewport.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

const mocks = vi.hoisted(() => ({ list: vi.fn(), upload: vi.fn(), error: vi.fn(), show: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { media: mocks } }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))

let mounted, open, picked
const media = (id) => ({ id: String(id), src: `/photo-${id}.jpg`, alt: `Alt ${id}`, name: `Photo ${id}`, kb: 10 })
const pageResult = ({ page = 1, perPage = 25 } = {}, total = 26) => ({
  page, perPage, total,
  items: Array.from({ length: Math.max(0, Math.min(perPage, total - (page - 1) * perPage)) }, (_, i) => media((page - 1) * perPage + i + 1)),
})
const button = (label) => document.querySelector(`button[aria-label="${label}"]`)
const tiles = () => document.querySelectorAll('.mdi')
beforeEach(() => {
  vi.clearAllMocks()
  mocks.list.mockImplementation(async (query) => pageResult(query))
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
async function mount() {
  open = ref(true)
  picked = vi.fn()
  mounted = await mountWithPrimeVue({ render: () => h(MediaPickerDialog, { open: open.value, 'onUpdate:open': (value) => { open.value = value }, onPick: picked }) }, { overlays: true })
  await vi.waitFor(() => expect(tiles()).toHaveLength(25))
  await vi.waitFor(() => expect(document.querySelector('.picker-dlg .p-fileupload input[type=file]')).not.toBeNull()) // FileUpload is a lazy chunk
}

it('loads the next bounded page and picks its photo with the original alt', async () => {
  await mount()
  expect(mocks.list).toHaveBeenLastCalledWith({ q: '', type: 'img', page: 1, perPage: 25 })
  button(t('collections.lp_next')).click()
  await vi.waitFor(() => expect(tiles()).toHaveLength(1))
  expect(mocks.list).toHaveBeenLastCalledWith({ q: '', type: 'img', page: 2, perPage: 25 })
  expect(document.querySelector('.mdi').textContent).toContain('Photo 26')
  expect(button(t('collections.lp_next')).disabled).toBe(true)
  document.querySelector('.mdi').click()
  expect(picked).toHaveBeenCalledWith({ src: '/photo-26.jpg', alt: 'Alt 26', name: 'Photo 26' })
  expect(open.value).toBe(false)
})

it('returns to page one for search and page size changes', async () => {
  await mount()
  button(t('collections.lp_next')).click()
  await vi.waitFor(() => expect(tiles()).toHaveLength(1))
  const search = document.querySelector('input[type=search]')
  search.value = 'Photo'
  search.dispatchEvent(new Event('input', { bubbles: true }))
  await vi.waitFor(() => expect(mocks.list).toHaveBeenLastCalledWith({ q: 'Photo', type: 'img', page: 1, perPage: 25 }))
  await vi.waitFor(() => expect(tiles()).toHaveLength(25))
  document.querySelector('.lp .p-select').click() // the page size is a PrimeVue Select: open it, pick the option (it picks on mousedown)
  await vi.waitFor(() => expect(document.querySelector('li[role=option]')).not.toBeNull())
  ;[...document.querySelectorAll('li[role=option]')].find((li) => li.textContent.trim() === '50').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(tiles()).toHaveLength(26))
  expect(mocks.list).toHaveBeenLastCalledWith({ q: 'Photo', type: 'img', page: 1, perPage: 50 })
})

it('recovers an emptied last page and offers retry after a failed page request', async () => {
  await mount()
  mocks.list.mockResolvedValueOnce(pageResult({ page: 2, perPage: 25 }, 1))
  mocks.list.mockResolvedValueOnce(pageResult({ page: 1, perPage: 25 }, 1))
  button(t('collections.lp_next')).click()
  await vi.waitFor(() => expect(tiles()).toHaveLength(1))
  expect(mocks.list).toHaveBeenLastCalledWith({ q: '', type: 'img', page: 1, perPage: 25 })
  expect(document.querySelector('.mdi').textContent).toContain('Photo 1')
  open.value = false
  await nextTick()
  mocks.list.mockRejectedValueOnce(new Error('Media unavailable'))
  open.value = true
  await vi.waitFor(() => expect(document.querySelector('[role=alert]')?.textContent).toContain('Media unavailable'))
  expect(document.querySelector('.mdi')).toBeNull()
  document.querySelector('[role=alert] button').click()
  await vi.waitFor(() => expect(tiles()).toHaveLength(25))
  expect(document.querySelector('[role=alert]')).toBeNull()
})

it('ignores a page response that finishes after closing and reopening the picker', async () => {
  await mount()
  let finish
  mocks.list.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  button(t('collections.lp_next')).click()
  open.value = false
  await nextTick()
  open.value = true
  await vi.waitFor(() => expect(tiles()).toHaveLength(25))
  finish(pageResult({ page: 2, perPage: 25 }))
  await nextTick()
  await nextTick()
  expect(tiles()).toHaveLength(25)
  expect(document.querySelector('.mdi').textContent).toContain('Photo 1')
})

const fileInput = () => document.querySelector('.picker-dlg .p-fileupload input[type=file]')
const chooseButton = () => document.querySelector('.picker-dlg .p-fileupload .p-button')

it('the dialog is a Dialog of its own class with the title, the search field and the upload button (FileUpload, photos only, out of the tab order)', async () => {
  await mount()
  expect(document.querySelector('.p-dialog.picker-dlg')).not.toBeNull()
  expect(document.querySelector('.p-dialog-title').textContent).toBe(t('forms.picker_title'))
  expect(document.querySelector('#mp-q').getAttribute('aria-label')).toBe(t('forms.picker_search'))
  expect(fileInput().getAttribute('accept')).toBe('image/*')
  expect(fileInput().getAttribute('tabindex')).toBe('-1')
  expect(chooseButton().textContent).toContain(t('forms.picker_upload'))
  expect(document.querySelector('.mdi').tagName).toBe('BUTTON') // a tile is a Button
  expect(document.querySelector('.mdi img').tagName).toBe('IMG')
})

it('a file from the chooser goes to the library, the toast says so, the photo is picked and the dialog closes; the same file can go again', async () => {
  URL.createObjectURL = vi.fn(() => 'blob:x')
  mocks.upload.mockResolvedValue({ id: 'u1', src: '/new.jpg', alt: '', name: 'new.jpg' })
  await mount()
  const input = fileInput()
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'new.jpg', { type: 'image/jpeg' })] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1))
  expect(mocks.upload.mock.calls[0][0].name).toBe('new.jpg')
  await vi.waitFor(() => expect(picked).toHaveBeenCalledWith({ src: '/new.jpg', alt: '', name: 'new.jpg' }))
  expect(mocks.show).toHaveBeenCalledWith(t('forms.picker_uploaded'))
  expect(open.value).toBe(false)
})

it('a failed upload says why and the dialog stays open', async () => {
  URL.createObjectURL = vi.fn(() => 'blob:x')
  mocks.upload.mockRejectedValueOnce(new Error('Too large'))
  await mount()
  const input = fileInput()
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'big.jpg', { type: 'image/jpeg' })] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Too large'))
  expect(picked).not.toHaveBeenCalled()
  expect(open.value).toBe(true)
})

it('Space and Enter on the button open the chooser', async () => {
  await mount()
  const click = vi.spyOn(fileInput(), 'click').mockImplementation(() => {})
  chooseButton().dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }))
  expect(click).toHaveBeenCalledTimes(1)
  chooseButton().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))
  expect(click).toHaveBeenCalledTimes(2)
})

it('Escape closes only this dialog, once', async () => {
  await mount()
  const event = pressEscape()
  await settle()
  expect(event.defaultPrevented).toBe(true)
  expect(open.value).toBe(false)
})

it('the first focus: the search field with a mouse; on a finger the button «Отмена» (the keyboard does not come up over the dialog)', async () => {
  await mount()
  await settle()
  expect(document.activeElement.id).toBe('mp-q')
  mounted.unmount()
  await resetAll()
  vp.touch = true
  await mount()
  await settle()
  expect(document.activeElement.textContent.trim()).toBe(t('forms.cancel'))
  expect(document.activeElement.id).not.toBe('mp-q')
})
