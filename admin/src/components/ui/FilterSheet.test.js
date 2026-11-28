// @vitest-environment jsdom
// The filters of a list (SPEC 4.7, 7.2): the fields stay where they are from 768 px; on a phone one button with the count opens a sheet with «Сбросить» and «Готово».
import { h } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import FilterSheet from './FilterSheet.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
async function mount(phone, props = {}) {
  vp.phone = phone
  mounted = await mountWithPrimeVue(FilterSheet, { props, slots: { default: () => h('input', { id: 'f1', class: 'the-field' }) } })
  await settle()
  return mounted.root
}
const q = (s) => document.querySelector(s)
const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text))

describe('from 768 px', () => {
  it('draws only the slot: no button, no sheet', async () => {
    const root = await mount(false, { count: 2 })
    expect(root.querySelector('.the-field')).not.toBeNull()
    expect(root.querySelector('button')).toBeNull()
  })
})

describe('on a phone', () => {
  it('one button «Фильтры» with the number of the active ones, and the fields only inside the sheet', async () => {
    const root = await mount(true, { count: 2 })
    expect(root.querySelector('.the-field')).toBeNull()
    const open = button(t('ui.filters'))
    expect(open.querySelector('.p-badge').textContent).toBe('2')
    expect(open.getAttribute('aria-haspopup')).toBe('dialog')
    open.click()
    await settle()
    expect(q('.p-drawer.itk-sheet .the-field')).not.toBeNull()
  })

  it('«Сбросить» is there only while something is on, and tells the owner; «Готово» closes the sheet', async () => {
    const onReset = vi.fn()
    await mount(true, { count: 1, onReset })
    button(t('ui.filters')).click()
    await settle()
    button(t('ui.reset')).click()
    expect(onReset).toHaveBeenCalledTimes(1)
    button(t('ui.done')).click()
    await settle()
    expect(q('.p-drawer')).toBeNull()
    mounted.unmount()
    await mount(true, { count: 0 })
    button(t('ui.filters')).click()
    await settle()
    expect(button(t('ui.reset'))).toBeUndefined()
  })

  it('Escape closes the sheet with one press and the focus is back on the button', async () => {
    await mount(true, { count: 1 })
    const open = button(t('ui.filters'))
    open.focus()
    open.click()
    await settle()
    pressEscape()
    await settle()
    expect(q('.p-drawer')).toBeNull()
    expect(document.activeElement).toBe(open)
  })
})
