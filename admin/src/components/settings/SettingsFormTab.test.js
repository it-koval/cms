// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import SettingsFormTab from './SettingsFormTab.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import '@/components/form/fieldTestKit.js' // the stubs PrimeVue asks the browser for

let m, form
beforeEach(() => {
  window.CSS ||= {}
  window.CSS.escape ||= (value) => String(value).replaceAll('"', '\\"')
  window.matchMedia = vi.fn(() => ({ matches: true }))
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => { m?.unmount(); m = null })
async function mount(readonly = false) {
  m = await mountWithPrimeVue(SettingsFormTab, { props: {
    readonly,
    sections: [{ key: 'contact', title: 'Contact', fields: [{ k: 'phone', t: 'text', label: 'Phone' }] }],
    data: { phone: '123' }, changed: new Set(),
  } })
  form = m.vm
}
it('reveals and focuses the exact settings field', async () => {
  await mount()
  const host = m.root
  expect(await form.focusField('phone')).toBe(true)
  expect(document.activeElement).toBe(host.querySelector('input'))
  expect(host.querySelector('[data-field-path="phone"]').classList.contains('hl')).toBe(true)
  expect(await form.focusField('secret')).toBe(false)
})
it('reveals a view-only field without focusing its edit control', async () => {
  await mount(true)
  const host = m.root
  expect(await form.focusField('phone')).toBe(true)
  expect(document.activeElement).not.toBe(host.querySelector('input'))
  expect(host.querySelector('[inert]')).toBeTruthy()
})

it('reveals and focuses a Select field: the combobox takes the focus', async () => {
  window.matchMedia = vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) // Select listens to the orientation
  m = await mountWithPrimeVue(SettingsFormTab, { props: {
    sections: [{ key: 'contact', title: 'Contact', fields: [{ k: 'kind', t: 'select', label: 'Kind', opts: [['a', 'Alpha'], ['b', 'Beta']] }] }],
    data: { kind: 'a' }, changed: new Set(),
  } })
  expect(await m.vm.focusField('kind')).toBe(true)
  expect(document.activeElement).toBe(m.root.querySelector('[role="combobox"]'))
})
