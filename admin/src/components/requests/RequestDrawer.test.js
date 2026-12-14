// @vitest-environment jsdom
// The request card on the real PrimeVue Drawer, SelectButton, Timeline (SPEC 2.5): the Drawer is teleported to <body>, so the card is read from `document`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RequestDrawer from './RequestDrawer.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

const mocks = vi.hoisted(() => ({ get: vi.fn(), resend: vi.fn(), update: vi.fn(), remove: vi.fn(), can: vi.fn(() => true), confirm: vi.fn(), show: vi.fn(), error: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { requests: { get: mocks.get, resend: mocks.resend, update: mocks.update, remove: mocks.remove } } }))
vi.mock('@/stores/app.js', () => ({ can: (area, action) => mocks.can(area, action) }))
vi.mock('@/schema/registry.js', () => ({ schema: { forms: [] }, byKey: () => null }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))
vi.mock('@/components/ui/useConfirm.js', async (importOriginal) => ({ ...(await importOriginal()), useConfirm: () => mocks.confirm }))
vi.mock('vue-router', () => ({ onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))

const request = { id: 41, form: 'order', dt: '2026-11-24T12:00:00Z', work: 'new', data: {}, comment: '', delivery: 'failed', st: 'failed', channels: [{ channel: 'telegram', state: 'failed', error: 'earlier failure' }], sendable: [], log: [] }
let mounted
const q = (selector) => document.querySelector(selector)
async function mount(props = {}) {
  mounted = await mountWithPrimeVue(RequestDrawer, { props: { requestId: request.id, ...props } })
  await settle()
}
const statusButtons = () => [...document.querySelectorAll('[aria-labelledby="rd-work"] button')]

beforeEach(() => {
  vi.clearAllMocks()
  mocks.can.mockImplementation(() => true)
  mocks.confirm.mockReset()
  mocks.remove.mockReset()
  mocks.get.mockResolvedValue(structuredClone(request))
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

describe('deleting a request', () => {
  it('hides the action without the delete right', async () => {
    mocks.can.mockImplementation((area, action) => action !== 'delete')
    await mount()
    expect(q('.rd-del')).toBeNull()
  })

  it('shows the action with the delete right', async () => {
    await mount()
    expect(q('.rd-del')?.textContent).toBe('Удалить заявку')
  })

  it('asks for confirmation and leaves the request alone when cancelled', async () => {
    const onClose = vi.fn(), onChanged = vi.fn()
    mocks.confirm.mockResolvedValue(false)
    await mount({ onClose, onChanged })
    q('.rd-del').click()
    await settle()
    expect(mocks.confirm).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ danger: true }))
    expect(mocks.remove).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('deletes after confirmation, refreshes the list and closes the card', async () => {
    const onClose = vi.fn(), onChanged = vi.fn()
    mocks.confirm.mockResolvedValue(true)
    mocks.remove.mockResolvedValue({ ok: true })
    await mount({ onClose, onChanged })
    q('.rd-del').click()
    await settle()
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(41)
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(mocks.show).toHaveBeenCalledExactlyOnceWith('Заявка № 41 удалена')
  })

  it('shows the refusal and keeps the card open', async () => {
    const onClose = vi.fn(), onChanged = vi.fn()
    mocks.confirm.mockResolvedValue(true)
    mocks.remove.mockRejectedValue(new Error('Нет прав'))
    await mount({ onClose, onChanged })
    q('.rd-del').click()
    await settle()
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith('Нет прав')
    expect(onClose).not.toHaveBeenCalled()
    expect(onChanged).not.toHaveBeenCalled()
    expect(q('.rd-del')).not.toBeNull()
  })

  it('sends once while deletion is still pending', async () => {
    let finish
    mocks.confirm.mockResolvedValue(true)
    mocks.remove.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    await mount()
    q('.rd-del').click()
    await settle()
    q('.rd-del').click()
    await settle()
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(41)
    expect(mocks.confirm).toHaveBeenCalledTimes(1)
    finish({ ok: true })
    await settle()
  })
})

describe('request card delivery actions', () => {
  it('places the retry action before a long form answer', async () => {
    mocks.get.mockResolvedValue({ ...structuredClone(request), note: 'Long answer '.repeat(8000) })
    await mount()
    const button = q('.rd-ch-b')
    const details = q('.rd-details')
    expect(button.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('queues with one click, blocks a second click while waiting and shows the accepted result', async () => {
    let finish
    mocks.resend.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    await mount()
    const button = q('.rd-ch-b')
    button.click()
    await settle()
    expect(button.disabled).toBe(true)
    button.click()
    expect(mocks.resend).toHaveBeenCalledExactlyOnceWith(41, { channel: 'telegram' })
    expect(document.body.textContent).not.toContain('Поставлено в очередь')
    finish({ ...structuredClone(request), queuedChannels: ['telegram'] })
    await settle()
    expect(mocks.show).toHaveBeenCalledExactlyOnceWith('Поставлено в очередь')
    expect(mocks.error).not.toHaveBeenCalled()
    expect(q('.p-drawer [role="status"]').textContent).toBe('Поставлено в очередь')
    expect(q('.rd-ch-b')).toBeNull()
    expect(document.body.textContent).not.toContain('Заявка № 41 доставлена')
  })

  it('preserves the retry action and reports the error when dispatch is rejected', async () => {
    mocks.resend.mockRejectedValue(new Error('Очередь временно недоступна'))
    await mount()
    q('.rd-ch-b').click()
    await settle()
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith('Очередь временно недоступна')
    expect(mocks.show).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toContain('Поставлено в очередь')
    expect(q('.rd-ch-b').disabled).toBe(false)
  })
})

describe('the work status is a SelectButton with a local model (SPEC 4.7 K-2)', () => {
  it('shows the status as pressed, picks another one, and keeps it on screen after the server says no', async () => {
    mocks.update.mockRejectedValue(new Error('Нет связи'))
    await mount()
    const [fresh, progress] = statusButtons()
    expect(fresh.getAttribute('aria-pressed')).toBe('true')
    progress.click()
    await settle()
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith(41, { work: 'progress' })
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith('Нет связи')
    // the refusal puts the control back on what the server has
    expect(statusButtons()[0].getAttribute('aria-pressed')).toBe('true')
    expect(statusButtons()[1].getAttribute('aria-pressed')).toBe('false')
  })

  it('after a refusal the same status can be picked again and goes through', async () => {
    mocks.update.mockRejectedValueOnce(new Error('Нет связи')).mockResolvedValueOnce({ ...structuredClone(request), work: 'progress' })
    await mount()
    statusButtons()[1].click()
    await settle()
    statusButtons()[1].click()
    await settle()
    expect(mocks.update).toHaveBeenCalledTimes(2)
    expect(statusButtons()[1].getAttribute('aria-pressed')).toBe('true')
    expect(statusButtons()[0].getAttribute('aria-pressed')).toBe('false')
  })

  it('pressing the status that is already set sends nothing and keeps it pressed', async () => {
    await mount()
    statusButtons()[0].click()
    await settle()
    expect(mocks.update).not.toHaveBeenCalled()
    expect(statusButtons()[0].getAttribute('aria-pressed')).toBe('true')
  })
})

describe('the drawer in the layer stack', () => {
  it('Escape closes the card once (the parent hears one close)', async () => {
    const onClose = vi.fn()
    await mount({ onClose })
    expect(q('.p-drawer')).not.toBeNull()
    pressEscape()
    await settle()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
