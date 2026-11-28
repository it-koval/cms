// @vitest-environment jsdom
// SPEC 7.1, 13.3: the full preview is a Dialog over the window. One Escape closes this one layer, the focus returns to the button that opened it,
// and the device switch does nothing when the picked device is already on.
import { h, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'
import FullPreview from './FullPreview.vue'

vi.mock('./PreviewFrame.vue', () => ({ default: { props: { phone: Boolean }, render() { return h('iframe', { class: 'pv-iframe', 'data-phone': String(this.phone) }) } } }))

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

async function open() {
  const shown = ref(false)
  const Host = {
    setup: () => () => [
      h('button', { id: 'openPv', onClick: () => { shown.value = true } }, 'Предпросмотр'),
      shown.value ? h(FullPreview, { page: { id: 'p1', title: 'Главная', locale: 'ru', sections: [{ id: 'a' }, { id: 'b', hidden: true }] }, onClose: () => { shown.value = false } }) : null,
    ],
  }
  mounted = await mountWithPrimeVue(Host, { overlays: true })
  await settle()
  const opener = document.querySelector('#openPv')
  opener.focus()
  opener.click()
  await settle()
  return { opener }
}

describe('FullPreview', () => {
  it('opens as a named dialog with the focus on «Закрыть»', async () => {
    await open()
    const dlg = document.querySelector('.fp-dialog')
    expect(dlg).not.toBeNull()
    expect(dlg.getAttribute('aria-label')).toBe(t('editor.preview_dialog'))
    expect(document.activeElement?.classList.contains('fp-close')).toBe(true)
  })

  it('Escape closes this one layer and the focus returns to the button that opened it', async () => {
    const { opener } = await open()
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(document.querySelector('.fp-dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('«Закрыть» also returns the focus to the opener', async () => {
    const { opener } = await open()
    document.querySelector('.fp-close').click()
    await settle()
    expect(document.querySelector('.fp-dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('picking the device that is already on changes nothing; the other one switches the frame', async () => {
    await open()
    const frame = () => document.querySelector('.pv-iframe').getAttribute('data-phone')
    const [desktop, phone] = [...document.querySelectorAll('.fp-dev .p-togglebutton')]
    expect(frame()).toBe('false')
    desktop.click()
    await settle()
    expect(frame()).toBe('false')
    phone.click()
    await settle()
    expect(frame()).toBe('true')
    phone.click()
    await settle()
    expect(frame()).toBe('true')
  })
})
