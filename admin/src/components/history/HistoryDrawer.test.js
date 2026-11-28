// @vitest-environment jsdom
// The history drawer on the real PrimeVue Drawer and SelectButton (SPEC 2.3, 4.7): the Drawer is teleported to <body>, so the screen is read from `document`.
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { t } from '@/i18n/index.js'
import { setLanguages } from '@/utils/locales.js'
import HistoryDrawer from './HistoryDrawer.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

const mocks = vi.hoisted(() => ({ list: vi.fn(), entry: vi.fn(), restore: vi.fn(), confirm: vi.fn(), notice: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { history: mocks } }))
// partial mocks: resetOverlays() of the test helper still finds resetConfirm and resetToast
vi.mock('@/components/ui/useConfirm.js', async (importOriginal) => ({ ...(await importOriginal()), useConfirm: () => mocks.confirm }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.notice, error: vi.fn() }) }))

let mounted
const revision = (action) => ({ id: 1, action, summary: [], against: [], userName: 'Editor', updatedAt: '2026-11-24T00:00:00Z', current: false, canRestore: action !== 'delete_locale' })
async function mountDrawer(options = {}) {
  const props = reactive({ open: false, kind: 'page', resourceId: 'page-id', ...options })
  mounted = await mountWithPrimeVue(HistoryDrawer, { props })
  props.open = true
  await settle()
  return props
}
const q = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const buttonNamed = (text) => all('button').find((b) => b.textContent.trim() === text)
// the restore button is the MAIN button of the drawer: a filled PrimeVue Button (it was .btn.primary); every test that finds it checks that
function restoreButton() {
  const button = buttonNamed(t('ui.history_restore'))
  if (button) {
    expect(button.classList.contains('p-button')).toBe(true)
    expect(button.classList.contains('p-button-outlined')).toBe(false)
    expect(button.classList.contains('p-button-text')).toBe(false)
  }
  return button
}
async function openRevision(action) {
  const entry = revision(action)
  mocks.list.mockResolvedValue({ items: [entry], total: 1, keep: 100 })
  mocks.entry.mockResolvedValue(entry)
  await mountDrawer()
  const currentBadge = q('.hd-now')
  q('.hd-row').click()
  await settle()
  return currentBadge
}
const languages = [{ code: 'ru', name: 'Русский' }, { code: 'kk', name: 'Қазақша' }]
beforeEach(() => { vi.resetAllMocks(); setLanguages({ main: 'ru', list: languages.slice(0, 1) }) })
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

it('shows a translation deletion as an audit entry without a current badge or restore', async () => {
  expect(await openRevision('delete_locale')).toBeNull()
  expect(restoreButton()).toBeUndefined()
  expect(document.body.textContent).not.toContain(t('ui.history_what_changes'))
  expect(buttonNamed(t('ui.back'))).toBeTruthy()
  expect(mocks.restore).not.toHaveBeenCalled()
})

it('keeps the restore action and comparison for an earlier editable version', async () => {
  await openRevision('edit')
  expect(restoreButton()).toBeTruthy()
  expect(document.body.textContent).toContain(t('ui.history_what_changes'))
})

it('shows the current revision of each language and restores a different language without replacing this editor', async () => {
  setLanguages({ main: 'ru', list: languages })
  const current = { ...revision('edit'), current: true, locale: 'ru' }
  const kk = { ...current, id: 2, locale: 'kk' }
  const old = { ...kk, id: 3, current: false }
  mocks.list.mockImplementation(async (_kind, _id, { scope }) => ({ items: scope === 'all' ? [current, kk, old] : [current], total: scope === 'all' ? 3 : 1, keep: 100 }))
  mocks.entry.mockResolvedValue(old)
  mocks.confirm.mockResolvedValue(true)
  mocks.restore.mockResolvedValue({ locale: 'kk' })
  const onRestored = vi.fn()
  await mountDrawer({ locale: 'ru', onRestored })
  expect(mocks.list.mock.lastCall[2]).toMatchObject({ locale: 'ru' })
  q('[data-history-scope="all"]').click()
  await settle()
  expect(mocks.list.mock.lastCall[2]).toMatchObject({ scope: 'all' })
  expect(all('.hd-now')).toHaveLength(2)
  expect(document.body.textContent).toContain('Қазақша')
  all('.hd-row')[2].click()
  await settle()
  restoreButton().click()
  await settle()
  expect(mocks.confirm.mock.lastCall[0].message).toContain('Қазақша')
  expect(mocks.restore).toHaveBeenCalledWith(3)
  expect(mocks.notice.mock.lastCall[0]).toContain('Қазақша')
  expect(onRestored).not.toHaveBeenCalled()
})

it('the language scope is a SelectButton: the chosen button pressed again changes nothing and loads nothing', async () => {
  setLanguages({ main: 'ru', list: languages })
  mocks.list.mockResolvedValue({ items: [{ ...revision('edit'), locale: 'ru' }], total: 1, keep: 100 })
  await mountDrawer({ locale: 'ru' })
  const calls = mocks.list.mock.calls.length
  const group = q('.hd-lang')
  expect(group.getAttribute('role')).toBe('group')
  const [thisLanguage, allLanguages] = [...group.querySelectorAll('button')]
  expect(thisLanguage.getAttribute('aria-pressed')).toBe('true')
  thisLanguage.click() // the same pick again
  await settle()
  expect(mocks.list).toHaveBeenCalledTimes(calls)
  expect(thisLanguage.getAttribute('aria-pressed')).toBe('true')
  allLanguages.click()
  await settle()
  expect(mocks.list).toHaveBeenCalledTimes(calls + 1)
  expect(allLanguages.getAttribute('aria-pressed')).toBe('true')
  allLanguages.click() // pressing the chosen one never clears the choice
  await settle()
  expect(mocks.list).toHaveBeenCalledTimes(calls + 1)
  expect(allLanguages.getAttribute('aria-pressed')).toBe('true')
})

it('drops detail responses from a previous language and list responses from a previous scope', async () => {
  setLanguages({ main: 'ru', list: languages })
  const ru = { ...revision('edit'), locale: 'ru' }
  let resolveList, resolveEntry
  mocks.list.mockImplementation(async (_kind, _id, { locale, scope }) => scope === 'all'
    ? new Promise((resolve) => { resolveList = resolve })
    : { items: locale === 'ru' ? [ru] : [], total: locale === 'ru' ? 1 : 0 })
  mocks.entry.mockImplementation(() => new Promise((resolve) => { resolveEntry = resolve }))
  const props = await mountDrawer({ locale: 'ru' })
  q('.hd-row').click()
  q('[data-history-scope="all"]').click()
  await settle()
  props.locale = 'kk'
  await settle()
  resolveList({ items: [ru], total: 1 })
  resolveEntry(ru)
  await settle()
  expect(q('.hd-row')).toBeNull()
  expect(q('.hd-lead')).toBeNull()
  expect(mocks.list.mock.lastCall[2]).toMatchObject({ locale: 'kk' })
})

it('updates the open language after restore and ignores completion after the language changes', async () => {
  setLanguages({ main: 'ru', list: languages })
  const kk = { ...revision('edit'), locale: 'kk' }
  const result = { locale: 'kk' }
  mocks.list.mockResolvedValue({ items: [kk], total: 1, keep: 100 })
  mocks.entry.mockResolvedValue(kk)
  mocks.confirm.mockResolvedValue(true)
  mocks.restore.mockResolvedValueOnce(result)
  const onRestored = vi.fn()
  const props = await mountDrawer({ locale: 'kk', onRestored })
  q('.hd-row').click()
  await settle()
  restoreButton().click()
  await settle()
  expect(onRestored).toHaveBeenCalledExactlyOnceWith(result)

  let complete
  mocks.restore.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve }))
  q('.hd-row').click()
  await settle()
  restoreButton().click()
  await settle()
  props.locale = 'ru'
  await settle()
  complete(result)
  await settle()
  expect(onRestored).toHaveBeenCalledTimes(1)
  expect(mocks.notice).toHaveBeenCalledTimes(1)
  expect(mocks.list.mock.lastCall[2]).toMatchObject({ locale: 'ru' })
})

it('refreshes the current editor after a sent restore even when the drawer was closed', async () => {
  const entry = { ...revision('edit'), locale: 'ru' }
  mocks.list.mockResolvedValue({ items: [entry], total: 1, keep: 100 })
  mocks.entry.mockResolvedValue(entry)
  mocks.confirm.mockResolvedValue(true)
  let complete
  mocks.restore.mockImplementation(() => new Promise((resolve) => { complete = resolve }))
  const onRestored = vi.fn()
  const props = await mountDrawer({ locale: 'ru', onRestored })
  q('.hd-row').click()
  await settle()
  restoreButton().click()
  await settle()
  props.open = false
  await settle()
  complete({ locale: 'ru' })
  await settle()
  expect(onRestored).toHaveBeenCalledExactlyOnceWith({ locale: 'ru' })
  expect(mocks.notice).toHaveBeenCalledTimes(1)
  expect(mocks.list).toHaveBeenCalledTimes(1)
})

it('Escape closes the drawer with one press, and never while a version is being restored (the cross and the mask wait as well)', async () => {
  const entry = { ...revision('edit'), locale: 'ru' }
  mocks.list.mockResolvedValue({ items: [entry], total: 1, keep: 100 })
  mocks.entry.mockResolvedValue(entry)
  mocks.confirm.mockResolvedValue(true)
  let complete
  mocks.restore.mockImplementation(() => new Promise((resolve) => { complete = resolve }))
  const onClose = vi.fn()
  await mountDrawer({ locale: 'ru', 'onUpdate:open': onClose })
  q('.hd-row').click()
  await settle()
  restoreButton().click()
  await settle()
  pressEscape()
  await settle()
  expect(onClose).not.toHaveBeenCalled()
  expect(q('.p-drawer-close-button')).toBeNull() // the cross is not drawn while restoring
  complete({ locale: 'ru' })
  await settle()
  await nextTick()
  pressEscape()
  await settle()
  expect(onClose).toHaveBeenCalledExactlyOnceWith(false)
})
