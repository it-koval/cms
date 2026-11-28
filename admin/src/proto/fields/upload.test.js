// @vitest-environment jsdom
// П4: FileUpload basic: `capture` reaches the inner <input type=file> through pt.input (SPEC У5); Space opens the picker via
// chooseButtonProps.onKeyup (И7); custom upload with auto.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import FileUpload from 'primevue/fileupload'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { installMatchMedia } from './setup.js'

beforeAll(() => installMatchMedia())
let mounted
afterEach(() => { mounted?.unmount(); mounted = null; vi.restoreAllMocks(); document.body.innerHTML = '' })

const fileInput = (el) => el.querySelector('input[type=file]')
const key = (target, type, code) => target.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true }))

async function basic(extra = {}, slots) {
  const up = ref(null)
  const onChooseKey = (e) => { if (e.code === 'Space') up.value?.choose() }
  const events = []
  mounted = await mountProto({
    render: () => h(FileUpload, {
      ref: up, mode: 'basic', auto: true, customUpload: true, accept: 'image/*', chooseLabel: 'Upload photo',
      chooseButtonProps: { severity: 'secondary', variant: 'outlined', onKeyup: onChooseKey },
      onUploader: (e) => events.push(e),
      ...extra,
    }, slots),
  })
  await flushPromises()
  const clicks = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
  return { up, events, clicks, button: () => mounted.el.querySelector('button'), input: () => fileInput(mounted.el) }
}

describe('capture (У5)', () => {
  it('pt.input.capture reaches the inner <input type=file>', async () => {
    const f = await basic({ pt: { input: { capture: 'environment' } } })
    expect(f.input().getAttribute('capture')).toBe('environment')
    expect(f.input().getAttribute('accept')).toBe('image/*')
  })

  it('without pt there is no capture; a plain `capture` attribute on the component lands on the ROOT div, not on the input', async () => {
    const f = await basic({ capture: 'environment' })
    expect(f.input().hasAttribute('capture')).toBe(false)
    expect(mounted.el.firstElementChild.getAttribute('capture')).toBe('environment')
  })

  it('two instances: gallery picker (no capture) and camera (capture) side by side, each opens its own input', async () => {
    mounted = await mountProto({
      render: () => [
        h(FileUpload, { mode: 'basic', auto: true, customUpload: true, accept: 'image/*', chooseLabel: 'Gallery', multiple: true }),
        h(FileUpload, { mode: 'basic', auto: true, customUpload: true, accept: 'image/*', chooseLabel: 'Camera', pt: { input: { capture: 'environment' } } }),
      ],
    })
    const inputs = [...mounted.el.querySelectorAll('input[type=file]')]
    expect(inputs.map((i) => i.hasAttribute('capture'))).toEqual([false, true])
    expect(inputs.map((i) => i.multiple)).toEqual([true, false])
  })
})

describe('opening the picker from the keyboard (И7)', () => {
  it('mouseup (button 0) opens it, the right button does not', async () => {
    const f = await basic()
    f.button().dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 2 }))
    expect(f.clicks).not.toHaveBeenCalled()
    f.button().dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }))
    expect(f.clicks).toHaveBeenCalledTimes(1)
  })

  it('Enter opens it exactly once (keydown.enter)', async () => {
    const f = await basic()
    key(f.button(), 'keydown', 'Enter')
    expect(f.clicks).toHaveBeenCalledTimes(1)
  })

  it('WITHOUT onKeyup, Space opens nothing (stock behaviour)', async () => {
    const f = await basic({ chooseButtonProps: { severity: 'secondary' } })
    key(f.button(), 'keydown', 'Space')
    key(f.button(), 'keyup', 'Space')
    f.button().click() // what a real browser adds on Space keyup: a click, which FileUpload basic does not listen to
    expect(f.clicks).not.toHaveBeenCalled()
  })

  it('WITH chooseButtonProps.onKeyup, Space keyup opens it exactly once', async () => {
    const f = await basic()
    key(f.button(), 'keydown', 'Space')
    expect(f.clicks).not.toHaveBeenCalled()
    key(f.button(), 'keyup', 'Space')
    expect(f.clicks).toHaveBeenCalledTimes(1)
    key(f.button(), 'keyup', 'KeyA')
    expect(f.clicks).toHaveBeenCalledTimes(1)
  })

  it('chooseButtonProps keeps its other props: severity/variant classes on the button, own onKeyup merged with the component listeners', async () => {
    const f = await basic()
    expect(f.button().className).toMatch(/p-button-outlined/)
    expect(f.button().className).toMatch(/p-button-secondary/)
  })

  it('the button is a real focusable <button>; the file input is not a tab stop of its own', async () => {
    const f = await basic()
    expect(f.button().tagName).toBe('BUTTON')
    expect(f.button().tabIndex).toBe(0)
    // PrimeVue hides the native input with CSS only and leaves tabindex at its default: that is a second tab stop for a screen reader / some browsers
    expect(f.input().tabIndex).toBe(0)
  })

  it('review fix: pt.input.tabindex = -1 takes the hidden native input out of the tab order, capture stays', async () => {
    const f = await basic({ pt: { input: { capture: 'environment', tabindex: -1 } } })
    expect(f.input().tabIndex).toBe(-1)
    expect(f.input().getAttribute('capture')).toBe('environment')
    expect(f.button().tabIndex).toBe(0)
    f.button().dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }))
    expect(f.clicks).toHaveBeenCalledTimes(1) // the picker still opens
  })
})

describe('custom upload with auto', () => {
  const pick = async (f, files) => {
    Object.defineProperty(f.input(), 'files', { configurable: true, value: files })
    f.input().dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()
  }
  it('emits uploader with the chosen file', async () => {
    const f = await basic()
    const file = new File(['x'], 'p.png', { type: 'image/png' })
    await pick(f, [file])
    expect(f.events.length).toBe(1)
    expect(f.events[0].files).toEqual([file])
  })

  it('a file that does not match accept shows an error message and no upload', async () => {
    const f = await basic()
    await pick(f, [new File(['x'], 'p.txt', { type: 'text/plain' })])
    expect(f.events.length).toBe(0)
    expect(mounted.el.querySelector('.p-message')).toBeTruthy()
  })

  it('clear() after the upload lets the same file be chosen again', async () => {
    const f = await basic()
    const file = new File(['x'], 'p.png', { type: 'image/png' })
    await pick(f, [file])
    f.up.value.clear()
    await flushPromises()
    await pick(f, [file])
    expect(f.events.length).toBe(2)
  })
})
