// @vitest-environment jsdom
// D2 of the browser acceptance (SPEC 7.1, prototype P2): inside a Dialog the first Escape closes the list of a real PageSelect, the second closes the Dialog.
// The key arrives at the focused element of the Select (span.p-select-label) and at document; the Android user agent of a phone emulation must not swallow it.
import { h, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeLower, mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import MultiSelect from 'primevue/multiselect'
import PageSelect from './PageSelect.vue'

vi.setConfig({ testTimeout: 30000 })
let mounted
afterEach(async () => { vi.restoreAllMocks(); await settle(); mounted?.unmount(); mounted = null; await resetAll() })

const OPTIONS = [{ value: '', label: 'Top' }, { value: 'p1', label: 'About' }]

async function open() {
  const state = { open: ref(true) }
  const closeDialog = vi.fn()
  const Lower = makeLower('dialog', state, { onClose: closeDialog, content: () => [h(PageSelect, { id: 'tpl', modelValue: '', options: OPTIONS, ariaLabel: 'Template' })] })
  mounted = await mountRender(() => [h(Lower)])
  const label = document.querySelector('#tpl')
  label.focus()
  label.click()
  await settle()
  expect(label.getAttribute('aria-expanded')).toBe('true')
  expect(document.querySelector('.p-select-overlay')).not.toBeNull()
  return { state, closeDialog, label }
}

describe('Escape in a Select inside a Dialog', () => {
  for (const ua of ['desktop', 'android']) {
    it(`${ua}: the first Escape on the focused Select closes the list, the second closes the Dialog`, async () => {
      if (ua === 'android') vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36')
      const { state, closeDialog, label } = await open()
      pressEscape(label)
      await settle()
      expect(label.getAttribute('aria-expanded')).toBe('false')
      expect(document.querySelector('.p-select-overlay')).toBeNull()
      expect(closeDialog).not.toHaveBeenCalled()
      expect(state.open.value).toBe(true)
      pressEscape(label)
      await settle()
      expect(closeDialog).toHaveBeenCalledTimes(1)
      expect(state.open.value).toBe(false)
    })
  }

  it('the first Escape on document (focus not in the Select) also closes the list first', async () => {
    const { state, closeDialog, label } = await open()
    document.body.focus()
    pressEscape(document.body)
    await settle()
    expect(label.getAttribute('aria-expanded')).toBe('false')
    expect(closeDialog).not.toHaveBeenCalled()
    pressEscape(document.body)
    await settle()
    expect(closeDialog).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })

  // D2, round 2: a panel that plays its leave animation is still in body; it must not take the second, quick Escape
  it('two Escapes in a row, without waiting for the leave animation: the list, then the Dialog', async () => {
    const { state, closeDialog, label } = await open()
    pressEscape(label)
    await new Promise((r) => setTimeout(r, 15)) // the panel is leaving: no settle()
    expect(label.getAttribute('aria-expanded')).toBe('false')
    pressEscape(label)
    await settle()
    expect(closeDialog).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })
})

// MultiSelect (ListFilters): its combobox is a hidden readonly <input>, the container's click opens and closes the list
describe('Escape in a MultiSelect inside a Dialog and a Drawer', () => {
  for (const kind of ['dialog', 'drawer']) {
    for (const ua of ['desktop', 'android']) {
      it(`${kind}, ${ua}: Escape closes the list of the MultiSelect first, a quick second Escape closes the ${kind}`, async () => {
        if (ua === 'android') vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36')
        const state = { open: ref(true) }
        const onClose = vi.fn()
        const Lower = makeLower(kind, state, { onClose, content: () => [h(MultiSelect, { inputId: 'ms', modelValue: [], options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], optionLabel: 'label', optionValue: 'value', 'aria-label': 'Filter' })] })
        mounted = await mountRender(() => [h(Lower)])
        const combo = document.querySelector('#ms')
        combo.focus()
        document.querySelector('.p-multiselect').click()
        await settle()
        expect(combo.getAttribute('aria-expanded')).toBe('true')
        expect(document.querySelector('.p-multiselect-overlay')).not.toBeNull()
        pressEscape(document.body) // the focus is not in the MultiSelect or the UA ignores the key: the coordinator closes it
        await new Promise((r) => setTimeout(r, 15)) // the panel is still leaving: no settle()
        expect(combo.getAttribute('aria-expanded')).toBe('false')
        expect(onClose).not.toHaveBeenCalled()
        pressEscape(document.body)
        await settle()
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(state.open.value).toBe(false)
      })
    }
  }
})
