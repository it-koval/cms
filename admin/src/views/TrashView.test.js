// @vitest-environment jsdom
// The trash on the real PrimeVue DataTable / DataView, SelectButton, Tag (SPEC 2.5): a table from 768 px, cards on a phone, «Вернуть» in one click.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TrashView from './TrashView.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({ trash: vi.fn(), restore: vi.fn(), push: vi.fn(), show: vi.fn(), error: vi.fn(), query: {} }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: mocks.query }), useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/api/index.js', () => ({ api: { history: { trash: mocks.trash, restore: mocks.restore } } }))
vi.mock('@/stores/app.js', () => ({ refreshCounters: vi.fn() }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))

const rows = [
  { id: 1, kind: 'page', key: 'tpl', keyTitle: 'Page', resourceId: 'p1', title: 'Old page', userName: 'Ann', deletedAt: '2026-11-24T10:00:00Z', wasLive: true, restorable: true, canRestore: true },
  { id: 2, kind: 'item', key: 'news', keyTitle: 'News', resourceId: 'n1', title: '', userName: '', deletedAt: '2026-11-23T10:00:00Z', wasLive: false, restorable: false, canRestore: true },
]
let mounted
const q = (s, root = document) => root.querySelector(s)
async function mount() {
  mounted = await mountWithPrimeVue(TrashView)
  await settle()
  return mounted.root
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.query = {}
  mocks.trash.mockResolvedValue({ items: rows })
  mocks.restore.mockResolvedValue({})
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

describe('the list', () => {
  it('from 768 px is a table with the Tag «Была опубликована» and a restore button that is off for what cannot be restored', async () => {
    vp.phone = false
    const root = await mount()
    expect(root.querySelector('.p-datatable')).not.toBeNull()
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(root.querySelector('tbody .p-tag').textContent).toBe(t('ui.trash_was_live'))
    const buttons = [...root.querySelectorAll('tbody button')].filter((b) => b.textContent.includes(t('ui.trash_restore')))
    expect(buttons.map((b) => b.disabled)).toEqual([false, true])
  })

  it('on a phone is a list of cards with the same actions', async () => {
    vp.phone = true
    const root = await mount()
    expect(root.querySelector('table')).toBeNull()
    expect(root.querySelectorAll('.at-card')).toHaveLength(2)
    expect(root.querySelectorAll('.at-card')[1].textContent).toContain(t('ui.trash_not_restorable'))
  })

  it('«Вернуть» restores in one click and goes to the record', async () => {
    vp.phone = false
    const root = await mount()
    ;[...root.querySelectorAll('tbody button')].find((b) => !b.disabled && b.textContent.includes(t('ui.trash_restore'))).click()
    await settle()
    expect(mocks.restore).toHaveBeenCalledExactlyOnceWith(1)
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/pages/p1')
  })
})

describe('the kind filter is a SelectButton', () => {
  it('«Все / Страницы / Записи»: a pick loads the kind, the same pick again loads nothing, the chosen one never clears', async () => {
    vp.phone = false
    const root = await mount()
    const group = root.querySelector('.tr-bar [role=group]')
    const [every, pages] = [...group.querySelectorAll('button')]
    expect(every.getAttribute('aria-pressed')).toBe('true')
    const calls = mocks.trash.mock.calls.length
    every.click(); await settle()
    expect(mocks.trash).toHaveBeenCalledTimes(calls)
    pages.click(); await settle()
    expect(mocks.trash).toHaveBeenLastCalledWith({ kind: 'page', key: '' })
    pages.click(); await settle()
    expect(mocks.trash).toHaveBeenCalledTimes(calls + 1)
    expect(pages.getAttribute('aria-pressed')).toBe('true')
  })
})

describe('errors and an empty trash', () => {
  it('an error is a Message with a retry', async () => {
    vp.phone = false
    mocks.trash.mockRejectedValueOnce(new Error('offline'))
    const root = await mount()
    expect(q('[role=alert]', root).textContent).toContain('offline')
    q('[role=alert] button', root).click(); await settle()
    expect(q('[role=alert]', root)).toBeNull()
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2)
  })
})
