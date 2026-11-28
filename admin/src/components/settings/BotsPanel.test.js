// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@/i18n/index.js'
import BotsPanel from './BotsPanel.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { settle, typeInto } from '@/components/form/fieldTestKit.js'

const mocks = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), show: vi.fn(), error: vi.fn(), confirm: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ afterEach: () => () => {} }), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { bots: { get: mocks.get, save: mocks.save } } }))
vi.mock('@/stores/app.js', () => ({ useLocaleGuard: vi.fn(), can: (area, action = 'view') => rights[area]?.includes(action) }))
vi.mock('@/components/ui/useToast.js', () => ({ useToast: () => ({ show: mocks.show, error: mocks.error }) }))
vi.mock('@/components/ui/useConfirm.js', () => ({ useConfirm: () => mocks.confirm }))

let rights
let m
const state = () => ({ telegram: { tokenSet: true, source: 'server', ready: true }, max: { tokenSet: false, source: null, ready: false } })
const telegramToken = '123456789:' + 'x'.repeat(35)
const mountPanel = async () => { m = await mountWithPrimeVue(BotsPanel); await settle(); await settle(); return m.root }
const section = (bot) => document.querySelector(`[aria-labelledby="bots-${bot}-heading"]`)
const button = (box, key) => [...box.querySelectorAll('button')].find((el) => el.textContent.trim() === t(key))
const field = (id) => document.getElementById(id)

beforeEach(() => {
  vi.clearAllMocks()
  rights = reactive({ 'set:bots': ['view', 'edit'] })
  mocks.get.mockResolvedValue(state())
  mocks.save.mockResolvedValue({ telegram: { tokenSet: true, source: 'admin', ready: true }, max: state().max })
  mocks.confirm.mockResolvedValue(true)
})
afterEach(() => { m?.unmount(); m = null })

describe('bot credentials settings', () => {
  it('shows safe server metadata and two empty password fields', async () => {
    const box = await mountPanel()
    expect(mocks.get).toHaveBeenCalledOnce()
    expect([...box.querySelectorAll('input')].map((el) => [el.type, el.value, el.getAttribute('autocomplete')])).toEqual([['password', '', 'new-password'], ['password', '', 'new-password']])
    expect(box.textContent).toContain(t('settings.bots_source_server'))
    expect(box.textContent).toContain(t('settings.bots_not_ready'))
    expect(button(section('telegram'), 'settings.save').disabled).toBe(true)
    expect([...box.querySelectorAll('button')].filter((el) => el.textContent.trim() === t('settings.save'))).toHaveLength(2)
    expect(field('bots-telegram-token').placeholder).toBe(t('settings.bots_token_server'))
    expect(field('bots-max-token').placeholder).toBe(t('settings.bots_token_none'))
    expect(box.textContent).toContain('@BotFather')
    expect([...box.querySelectorAll('a')].map((el) => el.getAttribute('href'))).toEqual(expect.arrayContaining(['https://business.max.ru/', 'https://dev.max.ru/']))
  })

  it('saves only a newly entered token and empties it after success', async () => {
    const box = await mountPanel()
    await typeInto(field('bots-telegram-token'), telegramToken)
    button(section('telegram'), 'settings.save').click()
    await settle()
    expect(mocks.save).toHaveBeenCalledWith({ telegram: { token: telegramToken } })
    expect(field('bots-telegram-token').value).toBe('')
    expect(box.textContent).toContain(t('settings.bots_source_admin'))
    expect(button(section('telegram'), 'settings.save').disabled).toBe(true)
  })

  it('confirms removing an admin token and displays the server fallback', async () => {
    mocks.get.mockResolvedValue({ ...state(), telegram: { tokenSet: true, source: 'admin', ready: true } })
    mocks.save.mockResolvedValue(state())
    const box = await mountPanel()
    button(box, 'settings.bots_clear').click()
    await settle()
    expect(mocks.confirm).toHaveBeenCalledOnce()
    expect(mocks.save).not.toHaveBeenCalled()
    button(section('telegram'), 'settings.save').click()
    await settle()
    expect(mocks.save).toHaveBeenCalledWith({ telegram: { clear: true } })
    expect(box.textContent).toContain(t('settings.bots_source_server'))
  })

  it('keeps the draft on a failed save and shows field validation', async () => {
    mocks.save.mockRejectedValue({ message: 'Check the token', details: { max: 'Invalid token' } })
    const box = await mountPanel()
    await typeInto(field('bots-max-token'), 'entered-secret')
    button(section('max'), 'settings.save').click()
    await settle()
    expect(field('bots-max-token').value).toBe('entered-secret')
    expect(field('bots-max-token').getAttribute('aria-invalid')).toBe('true')
    expect(field('bots-max-token').getAttribute('aria-describedby').split(' ')).toContain('bots-max-error')
    expect(document.getElementById('bots-max-error').textContent).toContain('Invalid token')
    expect(box.textContent).toContain('Invalid token')
    expect(mocks.error).toHaveBeenCalledWith('Check the token')
  })

  it('saves a single block without discarding the other token draft', async () => {
    await mountPanel()
    await typeInto(field('bots-telegram-token'), telegramToken)
    await typeInto(field('bots-max-token'), 'max-new')
    button(section('telegram'), 'settings.save').click()
    await settle()
    expect(mocks.save).toHaveBeenCalledWith({ telegram: { token: telegramToken } })
    expect(field('bots-max-token').value).toBe('max-new')
    expect(field('bots-telegram-token').value).toBe('')
    expect(field('bots-telegram-token').placeholder).toBe(t('settings.bots_token_admin'))
  })

  it('supports retry after loading fails', async () => {
    mocks.get.mockRejectedValueOnce(new Error('Offline'))
    const box = await mountPanel()
    expect(box.textContent).toContain('Offline')
    button(box, 'settings.retry').click()
    await settle()
    expect([...box.querySelectorAll('input[type=password]')]).toHaveLength(2)
  })

  it('keeps metadata visible for a view-only role and makes controls inert', async () => {
    rights['set:bots'] = ['view']
    const box = await mountPanel()
    expect(box.textContent).toContain(t('settings.bots_readonly'))
    expect(box.querySelectorAll('[inert]')).toHaveLength(2)
    expect(button(box, 'settings.save')).toBeUndefined()
  })
})
