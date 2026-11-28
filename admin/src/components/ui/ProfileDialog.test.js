// @vitest-environment jsdom
// «Мой профиль» on the Dialog of PrimeVue (SPEC 4.4.3): Escape and a click on the mask ask before they drop what was typed, and a single Escape closes a single layer.
import { h, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Profile from './ProfileDialog.vue'
import LazyPanel from './LazyPanel.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetLayers } from './overlayStack.js'
import { settle } from '@/components/form/fieldTestKit.js'
import { t } from '@/i18n/index.js'
const mocks = vi.hoisted(() => ({ confirm: vi.fn(), update: vi.fn(), refresh: vi.fn(), app: null, changePassword: vi.fn() }))
vi.mock('@/stores/app.js', async () => {
  mocks.app = (await import('vue')).reactive({ user: { id: 'one', name: 'Original', email: 'old@example.test', roleName: 'Editor' }, siteInfo: { name: 'Site' } })
  return { app: mocks.app, refreshCurrentUser: mocks.refresh }
})
vi.mock('@/api/index.js', () => ({ api: { users: { update: mocks.update, changePassword: mocks.changePassword } } }))
vi.mock('./useConfirm.js', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('@/components/profile/TwoFactorPanel.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('@/components/profile/MyTokens.vue', () => ({ __esModule: true, default: { render: () => null } }))
let m
beforeEach(() => { vi.clearAllMocks(); mocks.confirm.mockResolvedValue(false); mocks.app.user.name = 'Original'; mocks.app.user.email = 'old@example.test' })
afterEach(() => { m?.unmount(); m = null; resetLayers() })

const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
const maskClick = () => {
  const mask = document.querySelector('.p-dialog-mask')
  mask.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  mask.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
}
async function open() {
  const props = reactive({ open: false, 'onUpdate:open': (value) => { props.open = value } })
  m = await mountWithPrimeVue(Profile, { props })
  props.open = true
  await settle()
  return props
}
const type = async (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); await settle() }

it.each(['Escape', 'mask'])('protects unsaved name and email on %s', async (action) => {
  const props = await open()
  await type('pf-name', 'Changed name'); await type('pf-email', 'new@example.test')
  const close = () => (action === 'Escape' ? escape() : maskClick())
  close(); await settle()
  expect(mocks.confirm).toHaveBeenCalledOnce()
  expect(props.open).toBe(true)
  expect(document.getElementById('pf-name').value).toBe('Changed name')
  expect(document.getElementById('pf-email').value).toBe('new@example.test')
  mocks.confirm.mockResolvedValueOnce(true); close(); await settle()
  expect(props.open).toBe(false)
})

it('closes at once on Escape when nothing was changed, and one Escape asks only once', async () => {
  const props = await open()
  escape(); await settle()
  expect(mocks.confirm).not.toHaveBeenCalled()
  expect(props.open).toBe(false)
})

it('the cross of the header is the same guarded way out', async () => {
  const props = await open()
  await type('pf-name', 'Changed')
  document.querySelector('.p-dialog-close-button').click(); await settle()
  expect(mocks.confirm).toHaveBeenCalledOnce()
  expect(props.open).toBe(true)
})

it('the fields of the password change take the autocomplete hints and show their text on request with a real button (aria-pressed, named, reachable by keyboard)', async () => {
  await open()
  ;[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t('ui.profile_pw_change')).click(); await settle()
  for (const [id, hint] of [['pf-pw-current', 'current-password'], ['pf-pw-new', 'new-password'], ['pf-pw-repeat', 'new-password']]) {
    const input = document.getElementById(id)
    expect(input.getAttribute('autocomplete')).toBe(hint)
    expect(input.type).toBe('password')
    const toggle = input.closest('.pwf').querySelector('button.pwf-toggle')
    expect(toggle, id).toBeTruthy()
    expect(toggle.tagName).toBe('BUTTON')
    expect(toggle.getAttribute('tabindex')).not.toBe('-1')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(toggle.getAttribute('aria-label')).toBe(t('primevue.aria_password_show'))
    toggle.focus() // the keyboard: a native button takes Enter and Space as a click
    expect(document.activeElement).toBe(toggle)
    toggle.click()
    await settle()
    expect(input.type, id).toBe('text')
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(toggle.getAttribute('aria-label')).toBe(t('primevue.aria_password_hide'))
    toggle.click()
    await settle()
    expect(input.type, id).toBe('password')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
  }
})

it('forgets what was typed in the password form when the profile is closed (P2-5): a reopened profile has no form and no password', async () => {
  const props = await open()
  ;[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t('ui.profile_pw_change')).click(); await settle()
  await type('pf-pw-current', 'old secret 123'); await type('pf-pw-new', 'new secret 1234'); await type('pf-pw-repeat', 'new secret 1234')
  expect(document.getElementById('pf-pw-current').value).toBe('old secret 123')
  escape(); await settle()
  expect(props.open).toBe(false)
  props.open = true; await settle()
  expect(document.getElementById('pf-pw-current')).toBeNull()
  ;[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t('ui.profile_pw_change')).click(); await settle()
  for (const id of ['pf-pw-current', 'pf-pw-new', 'pf-pw-repeat']) expect(document.getElementById(id).value, id).toBe('')
})

it('the cancel button of the password form empties it as well', async () => {
  await open()
  const change = () => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t('ui.profile_pw_change'))
  change().click(); await settle()
  await type('pf-pw-current', 'old secret 123')
  ;[...document.querySelectorAll('#pf-pw-form button')].find((b) => b.textContent.trim() === t('ui.cancel')).click(); await settle()
  expect(document.getElementById('pf-pw-form')).toBeNull()
  change().click(); await settle()
  expect(document.getElementById('pf-pw-current').value).toBe('')
})

it('fills the form when it is mounted already open (AppLayout mounts it on the first click), and a closed mount draws nothing', async () => {
  m = await mountWithPrimeVue(Profile, { props: { open: true } })
  await settle()
  expect(document.getElementById('pf-name').value).toBe('Original')
  expect(document.getElementById('pf-email').value).toBe('old@example.test')
  m.unmount(); m = await mountWithPrimeVue(Profile, { props: { open: false } })
  await settle()
  expect(document.getElementById('pf-name')).toBeNull()
})

it('a lost chunk of a section gives a message with «Повторить» in the section, and the button loads it again', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let fail = true
  const loader = vi.fn(() => (fail ? Promise.reject(new Error('Failed to fetch dynamically imported module')) : Promise.resolve({ default: { render: () => h('i', { id: 'lazy-ok' }) } })))
  m = await mountWithPrimeVue(LazyPanel, { props: { loader } })
  await settle()
  expect(document.querySelector('[data-lazy-error]').textContent).toContain(t('core.profile_load_failed'))
  fail = false
  document.querySelector('[data-action="retry"]').click(); await settle()
  expect(loader).toHaveBeenCalledTimes(2)
  expect(document.getElementById('lazy-ok')).not.toBeNull()
  expect(document.querySelector('[data-lazy-error]')).toBeNull()
})
