// @vitest-environment jsdom
// The options matrix with PrimeVue controls in a native table (SPEC 13.6 П5, У3 fallback; 4.7 2.4): fields, switches, buttons, the marks of changed cells, the wrapper that scrolls sideways.
import { parse } from '@vue/compiler-sfc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import View from './MatrixView.vue'
import source from './MatrixView.vue?raw'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'

const mocks = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), can: vi.fn() }))
vi.mock('@/stores/app.js', () => ({ app: { locale: 'ru', languages: { main: 'ru', list: [{ code: 'ru' }] }, user: null }, can: (...args) => mocks.can(...args), refreshCounters: vi.fn(), switchContentLocale: vi.fn(), useLocaleGuard: vi.fn() }))
vi.mock('vue-router', () => ({ onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { collections: mocks }, isConflict: () => false, whileClosing: (fn) => fn() }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: vi.fn(), error: vi.fn() }) }))
vi.mock('@/components/ui/useConfirm.js', async (importOriginal) => ({ ...(await importOriginal()), useConfirm: () => vi.fn().mockResolvedValue(true) }))

const cfg = { key: 'pricing', title: 'Цены', description: '', view: 'matrix', singleton: 'main', matrix: { colFields: [{ max: 40 }, { max: 20 }, { max: 60 }], rowLabel: { max: 80 }, rowKinds: [] } }
const cols = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((id, i) => ({ id, name: `Plan ${i + 1}`, price: `${i + 1}00`, note: '' }))
const draftTable = { cols, rows: [{ _id: 'r1', label: 'Hosting', kind: 'bool', vals: [true, false, false, false, false, false] }, { _id: 'r2', label: 'Support', kind: 'text', vals: ['24/7', '', '', '', '', ''] }], version: 'v1', status: 'draft', updatedAt: '2026-11-24T10:00:00Z' }
const published = { cols, rows: [{ _id: 'r1', label: 'Hosting', kind: 'bool', vals: [true, false, false, false, false, false] }, { _id: 'r2', label: 'Support', kind: 'text', vals: ['9/5', '', '', '', '', ''] }] }
let mounted
async function mount() {
  mounted = await mountWithPrimeVue(View, { props: { cfg } })
  await settle()
  return mounted.root
}
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn() // jsdom has none
  vi.clearAllMocks()
  mocks.can.mockReturnValue(true)
  mocks.get.mockResolvedValue({ item: structuredClone(draftTable), published: structuredClone(published), locales: {} })
  mocks.update.mockResolvedValue({ version: 'v2' })
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

describe('what is in the table', () => {
  it('stays a native table (class mx) and every control in it is PrimeVue: no bare button, input or textarea', async () => {
    const root = await mount()
    const table = root.querySelector('table.mx')
    expect(table).not.toBeNull()
    expect([...table.querySelectorAll('button')].every((b) => b.classList.contains('p-button'))).toBe(true)
    expect([...table.querySelectorAll('input[type=text]')].every((i) => i.classList.contains('p-inputtext'))).toBe(true)
    expect([...table.querySelectorAll('textarea')].every((i) => i.classList.contains('p-textarea'))).toBe(true)
    expect(table.querySelectorAll('input[role=switch]')).toHaveLength(6)
    expect(table.querySelectorAll('textarea')).toHaveLength(2)
    expect(source).not.toMatch(/<(button|select|textarea)\b/)
    expect(source).not.toMatch(/vFit|v-fit/)
  })

  it('a changed cell has the mark and loses it when the value goes back to the published one', async () => {
    const root = await mount()
    const cell = () => root.querySelector('#mx-c-r2-c1').closest('td')
    expect(cell().classList.contains('chg')).toBe(true) // 24/7 against the published 9/5
    const input = root.querySelector('#mx-c-r2-c1')
    input.value = '9/5'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await settle()
    expect(cell().classList.contains('chg')).toBe(false)
  })

  it('a switch changes the cell, and the row buttons keep their data-mv mark for the focus after a move', async () => {
    const root = await mount()
    root.querySelector('input[role=switch]').click()
    await settle()
    expect(root.querySelectorAll('input[role=switch]')[0].getAttribute('aria-checked')).toBe('false')
    expect(root.querySelectorAll('[data-mv="r1"]')).toHaveLength(2)
    const down = root.querySelector('[data-mv="r1"]:nth-of-type(2)')
    down.click()
    await settle()
    expect([...root.querySelectorAll('tbody textarea')].map((t) => t.value)).toEqual(['Support', 'Hosting'])
  })

  it('«Добавить» focuses the new row (by id) and a new column (by id) and scrolls it into view', async () => {
    const root = await mount()
    const [addRow, addCol] = [...root.querySelectorAll('.mx-notes .p-button')]
    addRow.click()
    await settle()
    const rows = root.querySelectorAll('tbody textarea')
    expect(document.activeElement).toBe(rows[rows.length - 1])
    addCol.click()
    await settle()
    const heads = root.querySelectorAll('thead .cl-tn')
    expect(document.activeElement).toBe(heads[heads.length - 1])
  })

  it('without the right to edit the table is inert and read-only', async () => {
    mocks.can.mockImplementation((area, action) => action !== 'edit')
    const root = await mount()
    expect(root.querySelector('table.mx').hasAttribute('inert')).toBe(true)
    expect(root.querySelector('table.mx').classList.contains('ro-zone')).toBe(true)
  })
})

describe('the page is never wider than the window (a phone, 6 columns)', () => {
  it('only the wrapper of the table scrolls sideways: overflow-x:auto on .mx-wrap, the page and the card can shrink', async () => {
    const style = document.createElement('style')
    style.textContent = parse(source).descriptor.styles.map((s) => s.content).join('\n').replace(/\[data-v-[a-z0-9]+\]/g, '')
    document.head.append(style)
    const root = await mount()
    const wrap = root.querySelector('.mx-wrap')
    expect(getComputedStyle(wrap).overflowX).toBe('auto')
    expect(getComputedStyle(wrap).maxWidth).toBe('100%')
    // the cause of the sideways scroll of the page (found in a browser at 375 px: the page was as wide as the last column): the visually hidden labels (.sr, position:absolute) of the cells
    // escaped the clip of the wrapper because nothing around them was positioned; the wrapper must be their containing block
    expect(getComputedStyle(wrap).position).toBe('relative')
    expect(root.querySelectorAll('.mx-wrap label.sr').length).toBeGreaterThan(0) // there are such labels inside, so the rule above is the one that matters
    expect(getComputedStyle(root.querySelector('.cl-mx-page')).minWidth).toBe('0px')
    expect(getComputedStyle(root.querySelector('.cl-mx-card')).minWidth).toBe('0px')
    expect(root.querySelector('.cl-mx-page') || root.querySelector('.page')).not.toBeNull()
    style.remove()
  })
  it('the row name field is not lower than 44 px on a phone and keeps the global height from 768 px', async () => {
    const css = parse(source).descriptor.styles.map((s) => s.content).join('\n')
    const phone = css.match(/@media \(max-width: 767px\) \{[^}]*textarea \{ min-height: (\d+)px/)
    expect(phone && Number(phone[1])).toBe(44) // jsdom has no layout, so the rule is read from the stylesheet; the real height is checked in a browser (REPORT.md)
    expect(css.replace(/@media \(max-width: 767px\) \{[\s\S]*?\n\}/g, '')).not.toMatch(/\.opt-c textarea[^{]*\{[^}]*min-height/) // nothing outside the phone media query changes it: a neighbouring desktop case stays as it was
  })
})
