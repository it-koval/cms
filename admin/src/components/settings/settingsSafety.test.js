// @vitest-environment jsdom
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Mail from './MailPanel.vue'
import Theme from './ThemePanel.vue'
import Color from './ThemeColor.vue'
import Bots from './BotsPanel.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pickOption, settle } from '@/components/form/fieldTestKit.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({ mail: { get: vi.fn(), save: vi.fn() }, theme: { get: vi.fn(), save: vi.fn(), preview: vi.fn() }, bots: { get: vi.fn(), save: vi.fn() } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ afterEach: () => () => {} }), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))
vi.mock('@/stores/app.js', () => ({ can: () => true, app: { user: null }, useLocaleGuard: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: mocks }))
vi.mock('@/utils/theme.js', () => ({ applyTheme: vi.fn() }))
vi.mock('@/components/ui/useToast.js', () => ({ useToast: () => ({ show: vi.fn(), error: vi.fn() }) }))
const theme = () => ({ theme: { brand: '#123456', accent: '#654321', radius: 6 }, defaults: { brand: '#123456', accent: '#654321', radius: 6 }, checks: { brand: { ok: true }, accent: { ok: true } }, ladder: { brand: {}, accent: {} }, vars: {} })
let m
const tick = async () => { for (let i = 0; i < 5; i++) { await Promise.resolve(); await nextTick() } await settle() }
beforeEach(() => {
  vi.clearAllMocks()
  mocks.mail.get.mockResolvedValue({ enabled: false, host: '', port: '', encryption: 'starttls', username: '', fromAddress: '', fromName: '' })
  mocks.theme.get.mockResolvedValue(theme()); mocks.theme.preview.mockResolvedValue(theme())
  mocks.bots.get.mockResolvedValue({ telegram: {}, max: {} })
})
afterEach(() => { m?.unmount(); m = null })
async function mount(View, props = {}) {
  m = await mountWithPrimeVue(View, { props })
  await tick()
  return m.vm.$.setupState
}
// a control that cannot be edited: a disabled input, or a PrimeVue control that says aria-disabled (Select, the handle of Slider) or sits in a disabled root
const locked = (el) => el.disabled === true || el.getAttribute('aria-disabled') === 'true' || !!el.closest('.p-disabled')
function expectError(control, text) {
  control.focus()
  expect(document.activeElement).toBe(control)
  expect(control.getAttribute('aria-invalid')).toBe('true')
  const descriptions = (control.getAttribute('aria-describedby') || '').split(' ').map((id) => document.getElementById(id)?.textContent)
  expect(descriptions).toContain(text)
}
it('associates every mail setting error with its focusable control', async () => {
  const state = await mount(Mail)
  const fields = { host: 'ml-host', port: 'ml-port', encryption: 'ml-enc', username: 'ml-user', password: 'ml-pass', fromAddress: 'ml-from', fromName: 'ml-name' }
  for (const key of Object.keys(fields)) state.errors[key] = 'Invalid ' + key
  await tick()
  for (const [key, id] of Object.entries(fields)) expectError(document.getElementById(id), 'Invalid ' + key)
})
it('associates bot token errors as well as the existing help', async () => {
  const state = await mount(Bots)
  for (const channel of ['telegram', 'max']) state.errors[channel] = 'Invalid ' + channel
  await tick()
  for (const channel of ['telegram', 'max']) {
    const control = document.getElementById('bots-' + channel + '-token')
    expectError(control, 'Invalid ' + channel)
    expect(control.getAttribute('aria-describedby').split(' ')).toContain('bots-' + channel + '-help')
  }
})
it('associates color validation and readability failures with both controls', async () => {
  const props = reactive({ id: 'brand', label: 'Brand', modelValue: '#123456', error: 'Invalid color' })
  await mount(Color, props)
  for (const id of ['brand', 'brand-hex']) expectError(document.getElementById(id), 'Invalid color')
  props.error = ''; props.check = { ok: false, ratio: 2 }; await tick()
  const message = m.root.querySelector('.err').textContent
  for (const id of ['brand', 'brand-hex']) expectError(document.getElementById(id), message)
})
it('associates a radius error with the handle of the slider', async () => {
  const state = await mount(Theme)
  // load() fills the draft after `saved`, so the watcher on the draft asks for one preview 120 ms after mount; its answer clears errors.radius. Wait for it, then set the error (old behaviour of load, not changed here).
  await vi.waitFor(() => expect(mocks.theme.preview).toHaveBeenCalled())
  await tick()
  state.errors.radius = 'Invalid radius'; await tick()
  const handle = document.querySelector('#th-radius [role=slider]')
  expect(handle).toBeTruthy()
  expectError(handle, 'Invalid radius')
  expect(handle.getAttribute('aria-labelledby')).toBe('th-radius_l')
})
it('the preview takes the variables of the draft and its components get the theme as dt', async () => {
  mocks.theme.get.mockResolvedValue({ ...theme(), vars: { '--brand': '#abcdef' } })
  mocks.theme.preview.mockImplementation(async (draft) => ({ ...theme(), vars: { '--brand': draft.brand } })) // the server answers with the variables of the draft it was given
  const state = await mount(Theme)
  await vi.waitFor(() => expect(mocks.theme.preview).toHaveBeenCalled()) // load() fills the draft: one preview of the unchanged draft
  await tick()
  const prev = document.querySelector('.th-prev')
  expect(prev.getAttribute('style')).toContain('--brand: #123456')
  // a new colour in the draft goes to the server as is, and the variables of the answer are what the preview box carries (not the old ones, not the saved look)
  mocks.theme.preview.mockClear()
  state.draft.brand = '#ff0000'
  await vi.waitFor(() => expect(mocks.theme.preview).toHaveBeenCalledWith({ brand: '#ff0000', accent: '#654321', radius: 6 }))
  await tick()
  expect(prev.getAttribute('style')).toContain('--brand: #ff0000')
  expect(prev.getAttribute('style')).not.toContain('#123456')
  // the components of the preview are the real ones, and each takes the theme through `dt`: that is a style written for it, whose values are the variables of the theme (theme 'none': no other style of PrimeVue is in the document)
  expect(prev.querySelector('.p-button')).toBeTruthy()
  expect(prev.querySelector('.p-tag')).toBeTruthy()
  const css = [...document.querySelectorAll('style')].map((el) => el.textContent).join('\n')
  expect(css).toContain('var(--brand')
})
it('moves the radius with the arrow keys of the slider handle', async () => {
  const state = await mount(Theme)
  const handle = document.querySelector('#th-radius [role=slider]')
  handle.focus()
  handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }))
  await tick()
  expect(state.draft.radius).toBe(7)
  handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true }))
  handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true }))
  await tick()
  expect(state.draft.radius).toBe(5)
  expect(handle.getAttribute('aria-valuenow')).toBe('5')
})
it.each([['mail', true], ['mail', false], ['theme', true], ['theme', false]])('prevents another edit while the %s save is pending and restores controls after success=%s', async (kind, success) => {
  const state = await mount(kind === 'mail' ? Mail : Theme)
  if (kind === 'mail') state.draft.fromName = 'Submitted sender'
  else state.draft.radius = 8
  let finish, fail
  mocks[kind].save.mockImplementationOnce(() => new Promise((resolve, reject) => { finish = resolve; fail = reject }))
  const saving = state.save(); await tick()
  const targets = kind === 'mail' ? ['ml-host', 'ml-port', 'ml-enc', 'ml-user', 'ml-pass', 'ml-from', 'ml-name'].map((id) => document.getElementById(id))
    : ['th-brand', 'th-brand-hex', 'th-accent', 'th-accent-hex'].map((id) => document.getElementById(id)).concat(document.querySelector('#th-radius [role=slider]'))
  for (const el of targets) expect(locked(el), el.id || 'slider').toBe(true)
  if (success) finish(kind === 'mail' ? { ...state.draft } : { ...theme(), theme: { ...state.draft } })
  else fail(new Error('Save refused'))
  await saving; await tick()
  expect(kind === 'mail' ? state.draft.fromName : state.draft.radius).toBe(kind === 'mail' ? 'Submitted sender' : 8)
  for (const el of targets) expect(locked(el), el.id || 'slider').toBe(false)
})

it.each([['ssl', '587'], ['ssl', ''], ['none', '587']])('keeps the saved %s port %s unchanged and clean on load', async (encryption, port) => {
  mocks.mail.get.mockResolvedValueOnce({ enabled: false, host: 'mail.example.test', port, encryption, username: '', fromAddress: '', fromName: '' })
  const state = await mount(Mail)
  expect(state.draft.port).toBe(port)
  expect(state.dirty).toBe(false)
})
it('adjusts the usual port only on an explicit encryption selection and keeps a custom port', async () => {
  mocks.mail.get.mockResolvedValueOnce({ enabled: false, host: '', port: 587, encryption: 'starttls', username: '', fromAddress: '', fromName: '' })
  const state = await mount(Mail)
  const select = document.getElementById('ml-enc')
  await pickOption(select, t('integrations.ml_enc_ssl'))
  expect(state.draft.port).toBe('465')
  state.draft.port = '2525'
  await pickOption(select, t('integrations.ml_enc_starttls'))
  expect(state.draft.port).toBe('2525')
})
it('picking the same encryption again changes nothing', async () => {
  mocks.mail.get.mockResolvedValueOnce({ enabled: false, host: '', port: 587, encryption: 'starttls', username: '', fromAddress: '', fromName: '' })
  const state = await mount(Mail)
  state.draft.port = '2525'
  await pickOption(document.getElementById('ml-enc'), t('integrations.ml_enc_starttls'))
  expect(state.draft.port).toBe('2525')
  expect(state.draft.encryption).toBe('starttls')
})
