// @vitest-environment jsdom
// The two panels of «Мой профиль» on PrimeVue: the code of the second factor (InputOtp, SPEC 13.3 И17) and the API keys (SPEC 13.4 В8: the new key goes to the clipboard at once).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TwoFactorPanel from './TwoFactorPanel.vue'
import MyTokens from './MyTokens.vue'
import { toastState } from '@/components/ui/useToast.js'
import { mountWithPrimeVue, resetOverlays } from '@/test/mountWithPrimeVue.js'
import { pickOption, settle } from '@/components/form/fieldTestKit.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({
  twofactor: { status: vi.fn(), setup: vi.fn(), enable: vi.fn(), disable: vi.fn(), recoveryCodes: vi.fn() },
  mcp: { mine: vi.fn(), create: vi.fn(), revokeMine: vi.fn() },
}))
vi.mock('@/api/index.js', () => ({ api: mocks }))
vi.mock('@/api/http.js', () => ({ boot: () => ({ site: { name: 'Site' } }) }))
vi.mock('@/stores/app.js', () => ({ app: { siteInfo: { name: 'Site' } } }))

let m
const writeText = vi.fn()
beforeEach(() => {
  vi.clearAllMocks()
  writeText.mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true })
})
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
const buttonByText = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text)
const paste = (target, text) => {
  const ev = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(ev, 'clipboardData', { value: { getData: () => text } })
  target.dispatchEvent(ev)
}

describe('TwoFactorPanel', () => {
  async function inSetup() {
    mocks.twofactor.status.mockResolvedValue({ enabled: false, required: true })
    mocks.twofactor.setup.mockResolvedValue({ secret: 'ABCDEFGH23456789', uri: '' })
    m = await mountWithPrimeVue(TwoFactorPanel, { props: { forced: true }, overlays: true })
    await settle(); await settle()
    buttonByText(t('core.tf_enable')).click()
    await settle(); await settle()
  }
  it('the code is six cells: «123 456» and «123-456» pasted into any cell fill all of them, and the first cell asks for one-time-code', async () => {
    await inSetup()
    const cells = () => [...m.root.querySelectorAll('.otp-field input')]
    expect(cells()).toHaveLength(6)
    expect(cells()[0].getAttribute('autocomplete')).toBe('one-time-code')
    for (const text of ['123 456', '123-456']) {
      paste(cells()[3], text); await settle()
      expect(cells().map((c) => c.value).join('')).toBe('123456')
      paste(cells()[0], '000000'); await settle()
    }
  })
  it('the form is sent from the button (and by Enter in a cell, which the browser turns into the same submit) with the digits only', async () => {
    mocks.twofactor.enable.mockResolvedValue({ recoveryCodes: ['aaaa-bbbb', 'cccc-dddd'] })
    await inSetup()
    paste(m.root.querySelector('.otp-field input'), '123 456'); await settle()
    const cell = m.root.querySelectorAll('.otp-field input')[4]
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    cell.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(false) // not swallowed: Enter in a cell is an implicit submit of the form
    m.root.querySelector('.tf-code').requestSubmit()
    await settle(); await settle()
    expect(mocks.twofactor.enable).toHaveBeenCalledWith('123456')
    expect(m.root.textContent).toContain('aaaa-bbbb')
    // the recovery codes: «Готово» waits for the box
    const done = buttonByText(t('core.tf_done'))
    expect(done.disabled).toBe(true)
    document.getElementById('tf-saved').click(); await settle()
    expect(buttonByText(t('core.tf_done')).disabled).toBe(false)
  })
  it('an empty code is not sent', async () => {
    await inSetup()
    m.root.querySelector('.tf-code').requestSubmit(); await settle()
    expect(mocks.twofactor.enable).not.toHaveBeenCalled()
    expect(m.root.querySelector('.err').textContent).toContain(t('core.tf_enter_code'))
  })
  it('copying the manual key goes through the clipboard and says so', async () => {
    await inSetup()
    buttonByText(t('core.tf_copy_key')).click(); await settle()
    expect(writeText).toHaveBeenCalledWith('ABCDEFGH23456789')
    expect(toastState.items.some((x) => x.message === t('core.tf_key_copied'))).toBe(true)
  })
})

describe('MyTokens', () => {
  const info = () => ({ endpoint: 'https://example.test/mcp', scopes: [{ key: 'read', label: 'Read', hint: 'See', available: true, excludes: [] }], expires: [30, 90, null], tokens: [] })
  beforeEach(() => { mocks.mcp.mine.mockResolvedValue(info()) })
  it('the new key is copied to the clipboard at once, with the toast «Ключ скопирован», and is shown once', async () => {
    mocks.mcp.create.mockResolvedValue({ plain: 'itk_secret_key', token: { name: 'My key' } })
    m = await mountWithPrimeVue(MyTokens, { overlays: true })
    await settle(); await settle()
    buttonByText(t('core.mt_create')).click(); await settle()
    const name = document.getElementById('mt-name'); name.value = 'My key'; name.dispatchEvent(new Event('input', { bubbles: true })); await settle()
    m.root.querySelector('.mt-form').requestSubmit()
    await settle(); await settle()
    expect(mocks.mcp.create).toHaveBeenCalledWith({ name: 'My key', scopes: ['read'], expires: 90 })
    expect(writeText).toHaveBeenCalledWith('itk_secret_key')
    expect(toastState.items.some((x) => x.message === t('core.tf_key_copied'))).toBe(true)
    expect(document.getElementById('mt-plain').value).toBe('itk_secret_key')
  })
  it('«Создать ключ» scrolls the form into view and puts the focus into the name (P2-6)', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    m = await mountWithPrimeVue(MyTokens, { overlays: true })
    await settle(); await settle()
    buttonByText(t('core.mt_create')).click(); await settle(); await settle()
    const name = document.getElementById('mt-name')
    expect(document.activeElement).toBe(name)
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })
    expect(scroll.mock.contexts[0]).toBe(name.closest('form'))
  })
  it('a browser that refuses the clipboard costs no error: the key stays on the screen with its own «Скопировать»', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    mocks.mcp.create.mockResolvedValue({ plain: 'itk_secret_key', token: { name: 'My key' } })
    m = await mountWithPrimeVue(MyTokens, { overlays: true })
    await settle(); await settle()
    buttonByText(t('core.mt_create')).click(); await settle()
    const name = document.getElementById('mt-name'); name.value = 'My key'; name.dispatchEvent(new Event('input', { bubbles: true })); await settle()
    m.root.querySelector('.mt-form').requestSubmit()
    await settle(); await settle()
    expect(document.getElementById('mt-plain').value).toBe('itk_secret_key')
    expect(toastState.items.some((x) => x.err)).toBe(false)
  })
  it('the term «без срока» is a real choice (Select takes null as «nothing chosen»: the options carry their own keys)', async () => {
    mocks.mcp.create.mockResolvedValue({ plain: 'k', token: { name: 'n' } })
    m = await mountWithPrimeVue(MyTokens, { overlays: true })
    await settle(); await settle()
    buttonByText(t('core.mt_create')).click(); await settle()
    const name = document.getElementById('mt-name'); name.value = 'n'; name.dispatchEvent(new Event('input', { bubbles: true })); await settle()
    await pickOption(document.getElementById('mt-exp'), t('core.mt_term_none'))
    m.root.querySelector('.mt-form').requestSubmit()
    await settle(); await settle()
    expect(mocks.mcp.create).toHaveBeenCalledWith({ name: 'n', scopes: ['read'], expires: null })
  })
})
