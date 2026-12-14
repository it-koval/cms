// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import SettingsFormTab from './SettingsFormTab.vue'
import { t } from '@/i18n/index.js'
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
async function mount(readonly = false, key = 'contact') {
  m = await mountWithPrimeVue(SettingsFormTab, { props: {
    readonly,
    sections: [{ key, title: 'Contact', fields: [{ k: 'phone', t: 'text', label: 'Phone' }] }],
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

afterEach(() => { delete window.ITK_ADMIN })

it('shows the analytics-off note above the fields of the analytics group only when the shell says disabled', async () => {
  window.ITK_ADMIN = { analytics: { enabled: false } }
  await mount(false, 'analytics')
  const card = m.root.querySelector('#card-analytics')
  const note = card.querySelector('.sf-off[role="status"][aria-live="polite"]')
  expect(note).not.toBeNull()
  expect(note.textContent).toContain(t('settings.analytics_off_lead'))
  expect(note.textContent).toContain(t('settings.analytics_off_text'))
  expect(note.compareDocumentPosition(card.querySelector('input')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

it.each([{ analytics: { enabled: true } }, {}, { analytics: { enabled: 0 } }])('shows no note when analytics is enabled or the shell does not say (%j)', async (shell) => {
  window.ITK_ADMIN = shell
  await mount(false, 'analytics')
  expect(m.root.querySelector('.sf-off')).toBeNull()
})

it('shows no note in another group even when analytics is off', async () => {
  window.ITK_ADMIN = { analytics: { enabled: false } }
  await mount()
  expect(m.root.querySelector('.sf-off')).toBeNull()
})
