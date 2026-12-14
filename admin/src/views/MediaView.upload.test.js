// @vitest-environment jsdom
// MediaView (SPEC 4.8.1, 13.4 В4): the upload through the two FileUpload (basic), the drop zone, the bulk move, the phone. Real PrimeVue; the API, the toasts, the tree and the card are stubs.
import { h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MediaView from './MediaView.vue'
import { FILES } from '@/components/media/mediaDrag.js'
import { t } from '@/i18n/index.js'
import { vp } from '@/utils/viewport.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { fileSize } from '@/components/media/fileSize.js'

vi.setConfig({ testTimeout: 30000 })
const mocks = vi.hoisted(() => ({ list: vi.fn(), move: vi.fn(), upload: vi.fn(), error: vi.fn(), show: vi.fn(), folder: 'f1' }))
vi.mock('@/stores/app.js', () => ({ can: () => true }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: { folder: mocks.folder } }), useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('@/api/index.js', () => ({ api: { media: {
  list: mocks.list,
  move: mocks.move,
  upload: mocks.upload,
  usage: async () => [],
  folders: async () => ({ folders: [{ id: 'f1', name: 'First' }, { id: 'f2', name: 'Other' }], total: 2, unfiled: 0 }),
} } }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))
vi.mock('@/components/media/FolderTree.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/media/MediaDrawer.vue', () => ({ default: { props: ['item'], render() { return h('i', { 'data-card': this.item ? this.item.id : '' }) } } }))
// the list of the bulk move is a PrimeVue Select, an overlay: jsdom does not open it. A native <select> that sends what Select sends (null for «nothing chosen»)
vi.mock('primevue/select', () => ({
  default: {
    props: ['modelValue', 'options', 'optionLabel', 'optionValue'],
    emits: ['update:modelValue', 'change'],
    render() {
      return h('select', {
        value: this.modelValue ?? '',
        onChange: (e) => {
          const value = e.target.value === '' ? null : e.target.value
          this.$emit('update:modelValue', value)
          this.$emit('change', { value })
        },
      }, [h('option', { value: '' }, '-'), ...(this.options || []).map((o) => h('option', { value: o[this.optionValue] }, o[this.optionLabel]))])
    },
  },
}))

const item = (id, extra = {}) => ({ id, name: `${id}.pdf`, type: 'pdf', kb: 1, folderId: 'f1', ...extra })
const page = (...items) => ({ items, total: items.length, page: 1, perPage: 50 })
const pdf = (name = 'a.pdf') => new File(['x'], name, { type: 'application/pdf' })
const tick = async () => { for (let i = 0; i < 6; i++) { await Promise.resolve(); await nextTick() } await settle() }
let mounted
beforeEach(() => {
  vi.clearAllMocks()
  mocks.folder = 'f1'
  mocks.list.mockResolvedValue(page(item('a'), item('b')))
  mocks.move.mockResolvedValue({ moved: 1 })
  mocks.upload.mockImplementation(async (file) => item(`new-${file.name}`, { name: file.name }))
  URL.createObjectURL = vi.fn(() => 'blob:x') // FileUpload makes a preview address for an image
  URL.revokeObjectURL = vi.fn()
})
afterEach(async () => { mounted?.unmount(); mounted = null; delete window.ITK_ADMIN; await resetAll() })
async function mount() {
  mounted = await mountWithPrimeVue(MediaView, { overlays: true })
  await tick()
  return mounted.root
}
const fileInputs = () => [...document.querySelectorAll('.page-h .p-fileupload input[type=file]')]
const chooseButton = () => document.querySelector('.page-h .p-fileupload .p-button')
/** The person chooses files in the window of the system: the `change` of the hidden input. */
async function choose(files, input = fileInputs()[0]) {
  Object.defineProperty(input, 'files', { configurable: true, value: files })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await tick()
}
const transfer = (types, files = []) => ({ types, files, dropEffect: 'none', getData: () => '' })
function fire(el, type, dataTransfer) {
  const ev = new Event(type, { bubbles: true, cancelable: true })
  ev.dataTransfer = dataTransfer
  el.dispatchEvent(ev)
  return ev
}

describe('«Загрузить» is FileUpload (basic)', () => {
  it('on a desktop: one button, a filtered chooser (photos and PDF), no camera; the hidden input is out of the tab order', async () => {
    await mount()
    expect(fileInputs()).toHaveLength(1)
    expect(fileInputs()[0].getAttribute('accept')).toBe('image/*,.pdf,application/pdf')
    expect(fileInputs()[0].getAttribute('tabindex')).toBe('-1')
    expect(fileInputs()[0].multiple).toBe(true)
    expect(chooseButton().textContent).toContain(t('forms.media_upload'))
  })

  it('one file goes into the open folder and its card opens; the toast names it', async () => {
    await mount()
    await choose([pdf('one.pdf')])
    expect(mocks.upload).toHaveBeenCalledTimes(1)
    expect(mocks.upload.mock.calls[0][0].name).toBe('one.pdf')
    expect(mocks.upload.mock.calls[0][1]).toBe('f1')
    expect(mocks.show).toHaveBeenCalledWith(t('forms.media_uploaded_one', { name: 'one.pdf' }))
    expect(document.querySelector('[data-card]').dataset.card).toBe('new-one.pdf')
  })

  it('a partial success: the good ones are counted, the failed one is named with the reason, no card opens', async () => {
    await mount()
    mocks.upload.mockImplementation(async (file) => { if (file.name === 'bad.pdf') throw new Error('Too large'); return item(`new-${file.name}`, { name: file.name }) })
    await choose([pdf('good.pdf'), pdf('bad.pdf')])
    expect(mocks.upload).toHaveBeenCalledTimes(2)
    expect(mocks.show).toHaveBeenCalledWith(t('forms.media_uploaded_one', { name: 'good.pdf' }))
    expect(mocks.error).toHaveBeenCalledWith(t('forms.media_fail_one', { name: 'bad.pdf', message: 'Too large' }))
    expect(document.querySelector('[data-card]').dataset.card).toBe('')
  })

  it('the same file can be chosen again and again (the uploader copies the files and clears FileUpload; a repeat is not dropped as a duplicate)', async () => {
    await mount()
    await choose([pdf('same.pdf')])
    await choose([pdf('same.pdf')])
    await choose([pdf('same.pdf')])
    expect(mocks.upload).toHaveBeenCalledTimes(3)
  })

  it('many files in a row go one after another with the original names', async () => {
    await mount()
    await choose([pdf('1.pdf'), pdf('2.pdf'), pdf('3.pdf')])
    expect(mocks.upload.mock.calls.map(([file]) => file.name)).toEqual(['1.pdf', '2.pdf', '3.pdf'])
    expect(mocks.show).toHaveBeenCalledWith(t('forms.media_uploaded_many', { count: 3 }))
  })

  it('Enter and Space on the button open the chooser (the button of FileUpload hears Enter, onKeyup adds Space)', async () => {
    await mount()
    const input = fileInputs()[0]
    const click = vi.spyOn(input, 'click').mockImplementation(() => {})
    chooseButton().dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }))
    expect(click).toHaveBeenCalledTimes(1)
    chooseButton().dispatchEvent(new KeyboardEvent('keyup', { key: 'a', code: 'KeyA', bubbles: true }))
    expect(click).toHaveBeenCalledTimes(1)
    chooseButton().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))
    expect(click).toHaveBeenCalledTimes(2)
  })

  it('while a file goes up the button is busy and the zone shows a progress bar with the text', async () => {
    await mount()
    let finish
    mocks.upload.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve(item('late')) }))
    await choose([pdf('slow.pdf')])
    expect(document.querySelector('.drop.busy')).not.toBeNull()
    expect(document.querySelector('.drop [role=progressbar]')).not.toBeNull()
    expect(document.querySelector('.drop').textContent).toContain(t('forms.media_progress', { current: 1, total: 1 }))
    finish()
    await tick()
    expect(document.querySelector('.drop.busy')).toBeNull()
  })
})

describe('the drop zone (our HTML5, И7)', () => {
  it('shows the shell limit beside the desktop upload instructions', async () => {
    window.ITK_ADMIN = { upload: { maxBytes: 5 * 1048576 } }
    await mount()
    expect(document.querySelector('.drop').textContent).toContain(t('forms.media_limit', { size: fileSize(5120) }))
  })

  it('has no limit text when the shell does not know the limit', async () => {
    window.ITK_ADMIN = {}
    await mount()
    expect(document.querySelector('.drop .md-small').textContent.trim()).toBe(t('forms.media_drop_sub'))
    expect(document.querySelector('.ml-limit')).toBeNull()
  })

  it('files dropped on the zone are uploaded; the zone lights up while files hover over it', async () => {
    await mount()
    const zone = document.querySelector('.drop')
    fire(zone, 'dragenter', transfer(['Files']))
    await nextTick()
    expect(zone.classList.contains('on')).toBe(true)
    fire(zone, 'dragleave', transfer(['Files']))
    await nextTick()
    expect(zone.classList.contains('on')).toBe(false)
    const drop = fire(zone, 'drop', transfer(['Files'], [pdf('dropped.pdf')]))
    await tick()
    expect(drop.defaultPrevented).toBe(true)
    expect(mocks.upload).toHaveBeenCalledTimes(1)
    expect(mocks.upload.mock.calls[0][0].name).toBe('dropped.pdf')
  })

  it('a tile of the grid dropped on the zone uploads nothing and does not light the zone', async () => {
    await mount()
    const zone = document.querySelector('.drop')
    fire(zone, 'dragenter', transfer([FILES]))
    await nextTick()
    expect(zone.classList.contains('on')).toBe(false)
    fire(zone, 'drop', transfer([FILES, 'text/plain'], []))
    await tick()
    expect(mocks.upload).not.toHaveBeenCalled()
  })

  it('the zone is a button for the keyboard: it opens the chooser of «Загрузить»', async () => {
    await mount()
    const click = vi.spyOn(fileInputs()[0], 'click').mockImplementation(() => {})
    document.querySelector('.drop .drop-pick').click()
    expect(click).toHaveBeenCalledTimes(1)
  })
})

describe('a phone (В4)', () => {
  it('shows the limit on one paragraph below the toolbar, without a drop zone', async () => {
    window.ITK_ADMIN = { upload: { maxBytes: 5 * 1048576 } }
    vp.phone = true
    await mount()
    expect(document.querySelector('.drop')).toBeNull()
    expect(document.querySelector('p.ml-limit')?.textContent).toBe(t('forms.media_limit', { size: fileSize(5120) }))
  })

  it('the drop zone is hidden, «Загрузить» and «Снять фото» stay; the camera input asks for the camera and photos only', async () => {
    vp.phone = true
    vp.touch = true
    await mount()
    expect(document.querySelector('.drop')).toBeNull()
    const inputs = fileInputs()
    expect(inputs).toHaveLength(2)
    expect(chooseButton().textContent).toContain(t('forms.media_upload_phone'))
    const cam = inputs[1]
    expect(cam.getAttribute('capture')).toBe('environment')
    expect(cam.getAttribute('accept')).toBe('image/*')
    expect(cam.multiple).toBe(false)
    expect(cam.getAttribute('tabindex')).toBe('-1')
    expect(document.querySelectorAll('.page-h .p-fileupload .p-button')[1].textContent).toContain(t('forms.media_camera'))
  })

  it('a photo from the camera is uploaded through the same flow, and the same shot can be taken again', async () => {
    vp.phone = true
    await mount()
    const cam = fileInputs()[1]
    await choose([new File(['x'], 'shot.jpg', { type: 'image/jpeg' })], cam)
    await choose([new File(['x'], 'shot.jpg', { type: 'image/jpeg' })], cam)
    expect(mocks.upload).toHaveBeenCalledTimes(2)
  })

  it('there is no zone, so the progress is a line with a bar under the toolbar', async () => {
    vp.phone = true
    await mount()
    let finish
    mocks.upload.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve(item('late')) }))
    await choose([pdf('slow.pdf')])
    const line = document.querySelector('.ml-progress')
    expect(line.textContent).toContain(t('forms.media_progress', { current: 1, total: 1 }))
    expect(line.querySelector('[role=progressbar]')).not.toBeNull()
    finish()
    await tick()
    expect(document.querySelector('.ml-progress')).toBeNull()
  })
})

describe('moving the ticked files («Перенести в…»)', () => {
  const pick = async (i) => { document.querySelectorAll('.mpick input')[i].click(); await tick() }
  const moveTo = async (value) => {
    const select = document.querySelector('.ml-bulk select')
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await tick()
  }

  it('the Checkbox of a tile is a real checkbox with a name; ticking shows the bar «Выбрано»', async () => {
    await mount()
    expect(document.querySelector('.ml-bulk')).toBeNull()
    expect(document.querySelector('.mpick input').getAttribute('aria-label')).toBe(t('forms.media_pick_file', { name: 'a.pdf' }))
    await pick(0)
    expect(document.querySelector('.ml-bulk').getAttribute('role')).toBe('region')
    expect(document.querySelector('.ml-bulk').getAttribute('aria-label')).toBe(t('forms.media_selected_region'))
    expect(document.querySelector('.ml-bulk b').textContent).toBe(t('forms.media_selected', { count: 1 }))
  })

  it('«Без папки» moves to the top level (null), a folder moves to its id', async () => {
    await mount()
    await pick(0)
    await moveTo('none')
    expect(mocks.move).toHaveBeenLastCalledWith(['a'], null)
    await pick(1)
    await moveTo('f2')
    expect(mocks.move).toHaveBeenLastCalledWith(['b'], 'f2')
  })

  it('the same item chosen twice in a row moves twice: the list is emptied after each move', async () => {
    await mount()
    await pick(0)
    await moveTo('none')
    expect(mocks.move).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.ml-bulk')).toBeNull() // the ticks are gone with the move
    await pick(0)
    await moveTo('none')
    expect(mocks.move).toHaveBeenCalledTimes(2)
  })

  it('«nothing chosen» (null) moves nothing', async () => {
    await mount()
    await pick(0)
    await moveTo('')
    expect(mocks.move).not.toHaveBeenCalled()
  })

  it('a failed move says why, the ticks stay, and the list does not keep a folder the files did not reach', async () => {
    await mount()
    mocks.move.mockRejectedValueOnce(new Error('No such folder'))
    await pick(0)
    await moveTo('f2')
    expect(mocks.error).toHaveBeenCalledWith('No such folder')
    expect(document.querySelector('.ml-bulk')).not.toBeNull()
    expect(document.querySelector('.ml-bulk select').value).toBe('')
  })

  it('«Снять выбор» clears the ticks', async () => {
    await mount()
    await pick(0)
    ;[...document.querySelectorAll('.ml-bulk button')].find((b) => b.textContent.trim() === t('forms.media_unselect')).click()
    await tick()
    expect(document.querySelector('.ml-bulk')).toBeNull()
  })
})

describe('the type filter (Select with the value empty string for «Любой тип»)', () => {
  const pickType = async (value) => {
    const select = document.querySelector('.ml-bar select')
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await tick()
  }

  it('choosing a type reloads the list once; choosing the same type again does not reload', async () => {
    await mount()
    const calls = () => mocks.list.mock.calls.length
    const start = calls()
    await pickType('img')
    expect(calls()).toBe(start + 1)
    expect(mocks.list.mock.calls.at(-1)[0].type).toBe('img')
    await pickType('img')
    expect(calls()).toBe(start + 1)
  })
})
