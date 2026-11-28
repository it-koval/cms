// @vitest-environment jsdom
// The health page on PrimeVue: the lists of failed tasks, undelivered requests and the schedule are tables from 768 px and cards on a phone (SPEC 4.4.3, T8).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import View from './HealthView.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({ report: vi.fn(), retry: vi.fn(), remove: vi.fn(), resend: vi.fn(), confirm: vi.fn(), show: vi.fn(), error: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { health: { report: mocks.report, retry: mocks.retry, remove: mocks.remove, resendRequest: mocks.resend, clearPageCache: vi.fn(), refreshUpdates: vi.fn() } } }))
vi.mock('@/stores/app.js', () => ({ can: () => true }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))
vi.mock('@/components/ui/useConfirm.js', async (importOriginal) => ({ ...(await importOriginal()), useConfirm: () => mocks.confirm }))

const report = () => ({
  status: 'warn', generatedAt: '2026-11-24T10:00:00Z',
  messenger: { queues: [{ name: 'async', waiting: 2 }], failed: { available: true, total: 2, items: [{ id: 7, label: 'Send mail', error: 'Timeout', errorClass: '', retries: 3, failedAt: '2026-11-24T09:00:00Z' }, { id: 8, label: 'Build map', error: '', errorClass: '', retries: 1, failedAt: null }] } },
  requests: { items: [{ id: 12, form: 'Contact', dt: '2026-11-24T09:30:00Z', error: 'SMTP', canResend: true, queuedChannels: [] }] },
  schedules: { items: [{ schedule: 'cache', trigger: 'every hour', next: '2026-11-24T11:00:00Z' }] },
  disk: [], versions: { php: '8.3', symfony: '7.4', itk: '0.4.0' }, updates: { hasUpdate: false, enabled: false, message: 'ok', checkedAt: null }, checks: [],
})
let mounted
const q = (selector) => document.querySelector(selector)
async function mount(width) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  Object.assign(vp, { phone: width < 768, compact: width < 768, touch: width < 768 })
  mounted = await mountWithPrimeVue(View)
  await settle()
  return mounted.root
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.report.mockImplementation(async () => report())
  mocks.retry.mockResolvedValue({})
  mocks.remove.mockResolvedValue({})
  mocks.confirm.mockResolvedValue(true)
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; Object.assign(vp, { phone: false, compact: false, touch: false }); await resetAll() })

describe.each([375, 320])('a phone, %ipx: cards instead of tables', (width) => {
  it('shows a card per failed task, per undelivered request and per schedule, with no table', async () => {
    const root = await mount(width)
    expect(root.querySelector('table')).toBeNull()
    expect(root.querySelectorAll('.hl-c')).toHaveLength(2 + 1 + 1)
    expect(root.querySelectorAll('.hl-c')[0].textContent).toContain('Send mail')
    expect(root.querySelectorAll('.hl-c')[1].textContent).toContain(t('settings.health_no_reason')) // a task without a reason says so
  })
  it('the buttons of a card repeat and drop the task; the drop asks first, and a refusal changes nothing', async () => {
    const root = await mount(width)
    const card = root.querySelector('.hl-c')
    const buttons = [...card.querySelectorAll('button')]
    expect(buttons.map((b) => b.textContent.trim())).toEqual([t('settings.retry'), t('settings.delete')])
    buttons[0].click(); await settle()
    expect(mocks.retry).toHaveBeenCalledWith(7)
    mocks.confirm.mockResolvedValueOnce(false)
    ;[...root.querySelector('.hl-c').querySelectorAll('button')][1].click(); await settle()
    expect(mocks.confirm).toHaveBeenCalledTimes(1)
    expect(mocks.remove).not.toHaveBeenCalled()
    ;[...root.querySelector('.hl-c').querySelectorAll('button')][1].click(); await settle()
    expect(mocks.remove).toHaveBeenCalledWith(7)
  })
  it('the card of an undelivered request has its own button to send it again', async () => {
    const root = await mount(width)
    const card = [...root.querySelectorAll('.hl-c')].find((c) => c.textContent.includes('Contact'))
    const btn = [...card.querySelectorAll('button')].find((b) => b.textContent.trim() === t('settings.health_resend'))
    expect(btn).toBeTruthy()
    mocks.resend.mockResolvedValue({ status: 'sent' })
    btn.click(); await settle()
    expect(mocks.resend).toHaveBeenCalledWith(12)
  })
})

describe('from 768 px: tables, no cards', () => {
  it('draws the three tables with their columns, and no phone card', async () => {
    const root = await mount(1280)
    expect(root.querySelectorAll('.p-datatable')).toHaveLength(3)
    expect(root.querySelector('.hl-c')).toBeNull()
    expect(q('[aria-label="' + t('settings.health_failed_table') + '"]')).not.toBeNull()
  })
})
