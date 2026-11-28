// @vitest-environment jsdom
// ImageEditorDialog (SPEC 4.8.4): Dialog with class itk-dialog-full, SelectButton for the mode, Buttons for the ratios, our own stage; the keyboard (step 0.01, Shift 0.05), Escape, save.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import ImageEditorDialog from './ImageEditorDialog.vue'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })
const mocks = vi.hoisted(() => ({ update: vi.fn(), error: vi.fn(), show: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { media: mocks } }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))

const photo = { id: 'm1', src: '/photo.jpg', w: 1600, h: 900, focal: null, crops: {} }
let mounted, open, saved
beforeEach(() => { vi.clearAllMocks(); mocks.update.mockImplementation(async (id, patch) => ({ ...photo, ...patch })) })
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
async function mount(item = photo, ratios = ['16:9', '1:1', '4:3']) {
  open = ref(true)
  saved = vi.fn()
  mounted = await mountWithPrimeVue({ render: () => h(ImageEditorDialog, { open: open.value, item, ratios, 'onUpdate:open': (v) => { open.value = v }, onSaved: saved }) }, { overlays: true })
  await settle()
}
const stage = () => document.querySelector('.ie-stage')
const box = () => document.querySelector('.ie-box')
const left = () => parseFloat(box().style.left)
const top = () => parseFloat(box().style.top)
const chip = (label) => [...document.querySelectorAll('.ie-ratios button')].find((b) => b.textContent.trim().startsWith(label))
const modeButtons = () => [...document.querySelectorAll('.ie-mode .p-togglebutton')]
/** One key press on the stage; Vue draws the result on the next tick. Returns the event. */
async function press(key, shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
  stage().dispatchEvent(event)
  await nextTick()
  return event
}

describe('the window', () => {
  it('a Dialog of the full-screen class with a title, the footer buttons «Отмена» and «Сохранить» (disabled until something changes)', async () => {
    await mount()
    expect(document.querySelector('.p-dialog.itk-dialog-full')).not.toBeNull()
    expect(document.querySelector('.p-dialog-title').textContent).toBe(t('forms.editor_title'))
    const [cancel, save] = [...document.querySelectorAll('.p-dialog-footer button')]
    expect(cancel.textContent.trim()).toBe(t('forms.cancel'))
    expect(save.textContent.trim()).toBe(t('forms.save'))
    expect(save.disabled).toBe(true)
  })

  it('Escape closes this layer once; the Cancel button closes it too', async () => {
    await mount()
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(open.value).toBe(false)
    open.value = true
    await settle()
    ;[...document.querySelectorAll('.p-dialog-footer button')][0].click()
    expect(open.value).toBe(false)
  })
})

describe('the mode and the ratios', () => {
  it('the mode switch is a group with two pressed-state buttons; pressing the chosen one again keeps it chosen (never empty)', async () => {
    await mount()
    expect(document.querySelector('.ie-mode').getAttribute('role')).toBe('group')
    expect(modeButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    modeButtons()[0].click()
    await settle()
    expect(modeButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    modeButtons()[1].click()
    await settle()
    expect(modeButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
  })

  it('a ratio button is pressed when chosen, and a second click on the chosen ratio keeps it pressed', async () => {
    await mount()
    expect(chip('16:9').getAttribute('aria-pressed')).toBe('true')
    chip('1:1').click()
    await settle()
    expect(chip('1:1').getAttribute('aria-pressed')).toBe('true')
    expect(chip('16:9').getAttribute('aria-pressed')).toBe('false')
    chip('1:1').click()
    await settle()
    expect(chip('1:1').getAttribute('aria-pressed')).toBe('true')
  })

  it('a ratio with a frame set by hand carries a dot and a hidden text a screen reader reads (no title attribute)', async () => {
    await mount({ ...photo, crops: { '4:3': { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } } })
    const manual = chip('4:3')
    expect(manual.querySelector('.ie-dot').getAttribute('aria-hidden')).toBe('true')
    expect(manual.querySelector('.sr').textContent).toBe(t('forms.editor_manual'))
    expect(manual.getAttribute('title')).toBeNull()
    expect(chip('1:1').querySelector('.sr')).toBeNull()
  })
})

describe('the keyboard on the stage', () => {
  it('arrows move the frame by 0.01 of the picture, Shift by 0.05; the frame never leaves the picture', async () => {
    await mount()
    chip('1:1').click() // a square on a 16:9 picture: room to move sideways, none up and down
    await settle()
    const start = left()
    await press('ArrowRight')
    expect(left() - start).toBeCloseTo(1, 1) // percent of the width
    await press('ArrowRight', true)
    expect(left() - start).toBeCloseTo(6, 1)
    await press('ArrowLeft', true)
    await press('ArrowLeft')
    expect(left()).toBeCloseTo(start, 1)
    const y = top()
    await press('ArrowDown')
    await press('ArrowUp', true)
    expect(top()).toBeCloseTo(y, 1) // full height: no room
    for (let i = 0; i < 30; i++) await press('ArrowRight', true)
    expect(left() + parseFloat(box().style.width)).toBeLessThanOrEqual(100.0001)
  })

  it('a key that is not an arrow is left alone; an arrow is taken (the page does not scroll)', async () => {
    await mount()
    chip('1:1').click()
    await settle()
    expect((await press('a')).defaultPrevented).toBe(false)
    expect((await press('ArrowRight')).defaultPrevented).toBe(true)
  })

  it('in the mode «Точка фокуса» the arrows move the point (0.01, Shift 0.05) from the middle; the point is drawn', async () => {
    await mount()
    modeButtons()[1].click()
    await settle()
    expect(document.querySelector('.ie-focal')).toBeNull()
    await press('ArrowRight')
    const point = () => parseFloat(document.querySelector('.ie-focal').style.left)
    expect(point()).toBeCloseTo(51, 1)
    await press('ArrowRight', true)
    expect(point()).toBeCloseTo(56, 1)
    await press('ArrowUp')
    expect(parseFloat(document.querySelector('.ie-focal').style.top)).toBeCloseTo(49, 1)
  })

  it('the stage can be reached by Tab and has a name', async () => {
    await mount()
    expect(stage().getAttribute('tabindex')).toBe('0')
    expect(stage().getAttribute('aria-label')).toBe(t('forms.editor_stage'))
  })
})

describe('save', () => {
  it('after a move the button works: PATCH { focal, crops } with the frame under its ratio, then saved and closed', async () => {
    await mount()
    chip('1:1').click()
    await settle()
    await press('ArrowRight')
    await settle()
    const save = [...document.querySelectorAll('.p-dialog-footer button')][1]
    expect(save.disabled).toBe(false)
    save.click()
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1))
    const [id, patch] = mocks.update.mock.calls[0]
    expect(id).toBe('m1')
    expect(patch.focal).toBeNull()
    expect(Object.keys(patch.crops)).toEqual(['1:1'])
    expect(patch.crops['1:1'].x).toBeCloseTo(0.21875 + 0.01, 3)
    await vi.waitFor(() => expect(saved).toHaveBeenCalledTimes(1))
    expect(open.value).toBe(false)
  })

  it('a failed save says why and keeps the window and the frame', async () => {
    await mount()
    mocks.update.mockRejectedValueOnce(new Error('Disk is full'))
    chip('1:1').click()
    await settle()
    await press('ArrowRight')
    await settle()
    const before = left()
    ;[...document.querySelectorAll('.p-dialog-footer button')][1].click()
    await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Disk is full'))
    expect(open.value).toBe(true)
    expect(left()).toBeCloseTo(before, 3)
  })
})
