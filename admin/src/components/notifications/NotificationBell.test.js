// @vitest-environment jsdom
// The bell and its panel on the real PrimeVue Button, Badge, Drawer, SelectButton (SPEC 4.4.5, 4.7 2.3): the Drawer is teleported to <body>, the bell stays where it is.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NotificationBell from './NotificationBell.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { notes, closePanel } from '@/stores/notifications.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn(), push: vi.fn(), open: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { notifications: { list: mocks.list, markRead: mocks.markRead, markAllRead: mocks.markAllRead } } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: vi.fn(), error: vi.fn() }) }))

const item = (id, over = {}) => ({ id, title: `Note ${id}`, body: '', link: '', level: 'info', read: false, createdAt: '2026-11-24T10:00:00Z', ...over })
let mounted
let serverUnread = 2 // what the server answers for the counter
const q = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const bell = () => q('.bell')
const named = (text) => all('button').find((b) => b.textContent.trim().startsWith(text))
async function mount() {
  mounted = await mountWithPrimeVue(NotificationBell)
  await settle()
}
beforeEach(() => {
  vi.clearAllMocks()
  serverUnread = 2
  Object.assign(notes, { unread: 2, items: [], total: 0, loading: false, more: false, loaded: false, error: '', unreadOnly: false, open: false })
  mocks.list.mockImplementation(async ({ unread, limit }) => {
    if (limit === 1) return { items: [], total: 0, unread: serverUnread }
    const items = [item(1, { link: '/pages/5' }), item(2, { link: 'https://example.org/x' }), item(3, { read: true })]
    return { items: unread ? items.filter((i) => !i.read) : items, total: unread ? 2 : 3, unread: 2 }
  })
  mocks.markRead.mockResolvedValue({ unread: 1 })
  mocks.markAllRead.mockResolvedValue({ unread: 0 })
  vi.stubGlobal('open', mocks.open)
})
afterEach(async () => { closePanel(); await settle(); mounted?.unmount(); mounted = null; await resetAll(); vi.unstubAllGlobals() })

describe('the bell', () => {
  it('opens the panel by a click on the button (and only by it), with the counter on the button', async () => {
    await mount()
    expect(q('.p-drawer')).toBeNull()
    expect(q('.itk-bell-n').textContent).toBe('2')
    expect(bell().getAttribute('aria-haspopup')).toBe('dialog')
    expect(bell().getAttribute('aria-expanded')).toBe('false')
    bell().click()
    await settle()
    expect(q('.p-drawer')).not.toBeNull()
    expect(bell().getAttribute('aria-expanded')).toBe('true')
    expect(all('.nt-row')).toHaveLength(3)
  })

  it('99+ for a big counter, no badge for zero, and the button is the same DOM node whatever the number is', async () => {
    serverUnread = 150
    await mount()
    const node = bell()
    expect(q('.itk-bell-n').textContent).toBe('99+')
    notes.unread = 0
    await settle()
    expect(q('.itk-bell-n')).toBeNull()
    notes.unread = 7
    await settle()
    expect(bell()).toBe(node)
    expect(q('.itk-bell-n').textContent).toBe('7')
  })

  it('Escape closes the panel with one press and the focus is back on the very same button', async () => {
    await mount()
    const node = bell()
    node.focus()
    node.click()
    await settle()
    pressEscape()
    await settle()
    expect(q('.p-drawer')).toBeNull()
    expect(notes.open).toBe(false)
    expect(document.activeElement).toBe(node)
  })

  it('closing while the list is still loading is safe: the late answer does not reopen or fill anything', async () => {
    let finish
    mocks.list.mockImplementation(({ limit }) => (limit === 1 ? Promise.resolve({ items: [], total: 0, unread: 2 }) : new Promise((resolve) => { finish = resolve })))
    await mount()
    bell().click()
    await settle()
    expect(q('.p-drawer .itk-sk')).not.toBeNull()
    pressEscape()
    await settle()
    finish({ items: [item(1)], total: 1, unread: 2 })
    await settle()
    expect(q('.p-drawer')).toBeNull()
    expect(notes.open).toBe(false)
    expect(notes.items).toHaveLength(0)
  })
})

describe('inside the panel', () => {
  it('«Все / Непрочитанные» is a SelectButton: the chosen one pressed again changes nothing', async () => {
    await mount()
    bell().click()
    await settle()
    const group = q('.nt-switch')
    const [allTab, unreadTab] = [...group.querySelectorAll('button')]
    expect(allTab.getAttribute('aria-pressed')).toBe('true')
    const calls = mocks.list.mock.calls.length
    allTab.click()
    await settle()
    expect(mocks.list).toHaveBeenCalledTimes(calls)
    unreadTab.click()
    await settle()
    expect(notes.unreadOnly).toBe(true)
    expect(mocks.list.mock.lastCall[0]).toMatchObject({ unread: true })
    expect(all('.nt-row')).toHaveLength(2)
    expect(unreadTab.getAttribute('aria-pressed')).toBe('true')
    unreadTab.click()
    await settle()
    expect(notes.unreadOnly).toBe(true)
    expect(unreadTab.getAttribute('aria-pressed')).toBe('true')
  })

  it('a row with an inner link marks it read, closes the panel and goes there; an outer link opens a new tab', async () => {
    await mount()
    bell().click()
    await settle()
    all('.nt-row')[0].click()
    await settle()
    expect(mocks.markRead).toHaveBeenCalledWith([1])
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/pages/5')
    expect(notes.open).toBe(false)
    bell().click()
    await settle()
    all('.nt-row')[1].click()
    await settle()
    expect(mocks.open).toHaveBeenCalledExactlyOnceWith('https://example.org/x', '_blank', 'noopener')
    expect(notes.open).toBe(true) // an outer link leaves the panel open
  })

  it('«Отметить всё прочитанным» marks them, switches itself off, and the focus stays on the button of the panel', async () => {
    await mount()
    bell().click()
    await settle()
    const mark = named(t('core.notes_mark_all'))
    mark.focus()
    mark.click()
    await settle()
    expect(mocks.markAllRead).toHaveBeenCalledTimes(1)
    expect(notes.unread).toBe(0)
    expect(q('.itk-bell-n')).toBeNull()
    expect(named(t('core.notes_mark_all')).disabled).toBe(true)
    // the panel closes, the focus goes back to the bell: the same node, although its counter has gone
    const node = bell()
    pressEscape()
    await settle()
    expect(bell()).toBe(node)
  })
})
