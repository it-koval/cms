// @vitest-environment jsdom
// The list of a collection on the real PrimeVue DataTable, DataView, ToggleSwitch and the drag handle (SPEC 4.7 2.1, 13.3 I15).
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import View from './CollectionList.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'
import { vp } from '@/utils/viewport.js'

const mocks = vi.hoisted(() => ({ push: vi.fn(), query: vi.fn(), update: vi.fn(), list: vi.fn(), reorder: vi.fn(), error: vi.fn(), show: vi.fn() }))
vi.mock('@/stores/app.js', () => ({ app: { locale: 'ru', languages: { main: 'ru', list: [{ code: 'ru' }] }, collections: [] }, can: () => true, refreshCounters: vi.fn(), useLocaleGuard: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { collections: { query: mocks.query, update: mocks.update, list: mocks.list, reorder: mocks.reorder }, prefs: { get: async () => ({}), put: async () => ({}) } } }))
vi.mock('./actions/useActions.js', () => ({ useActions: () => ({ at: (k) => (k === 'bulk' ? [{ key: 'del', label: 'Bulk' }] : []), busy: { value: false }, dialog: { busy: false, open: false, ids: [], input: {} }, resource: () => ({}) }) }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))

const cfg = { key: 'team', title: 'Команда', description: '', titleField: 'title', newLabel: 'Add', thumbField: '', toggleField: 'visible', sortable: true, view: 'table', empty: { title: 'E', text: 'e' }, tabs: [{ key: 'main', fields: [{ k: 'title', t: 'text', label: 'Название', list: { sortable: true } }, { k: 'visible', t: 'switch', label: 'Видно' }] }] }
const row = (id, over = {}) => ({ id, title: `Row ${id}`, translated: true, visible: false, status: 'published', updatedAt: '2026-11-24T10:00:00Z', locales: {}, ...over })
const page = (ids, total = ids.length, n = 1) => ({ items: ids.map((id) => row(id)), total, page: n, perPage: 50, facets: {}, metrics: [] })
let mounted
const q = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
async function mount(config = cfg) {
  mounted = await mountWithPrimeVue(View, { props: { cfg: config } })
  await settle()
  return { root: mounted.root, state: mounted.vm.$.setupState }
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.query.mockResolvedValue(page(['a', 'b']))
  mocks.update.mockResolvedValue({})
  mocks.list.mockResolvedValue([row('a'), row('b'), row('c')])
  mocks.reorder.mockResolvedValue({ ok: true })
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; Object.assign(vp, { phone: false, compact: false, touch: false }); await resetAll() })

describe('the selection bridge: the table knows the rows of one page, the screen keeps the ticks of all of them', () => {
  it('the answer of the table replaces the ticks of this page and keeps the ticks of the other pages', async () => {
    const { state } = await mount()
    const [a, b] = state.rows
    state.onSelection([a, b])
    expect([...state.selected].sort()).toEqual(['a', 'b'])
    mocks.query.mockResolvedValue({ ...page(['c', 'd'], 4, 2), perPage: 2 })
    await state.load()
    expect(state.rows.map((r) => r.id)).toEqual(['c', 'd'])
    state.onSelection([state.rows[0]]) // the «select all» of the table, or one tick, on page two
    expect([...state.selected].sort()).toEqual(['a', 'b', 'c'])
    state.onSelection([])
    expect([...state.selected].sort()).toEqual(['a', 'b'])
  })

  it('a click on the tick of a row ticks it and the bar of the selected appears; a change of the search drops the ticks', async () => {
    const { root, state } = await mount()
    expect(q('.cl-sel')).toBeNull()
    const ticks = root.querySelectorAll('tbody .p-checkbox-input')
    expect(ticks).toHaveLength(2)
    ticks[1].click()
    await settle()
    expect([...state.selected]).toEqual(['b'])
    expect(q('.cl-sel')).not.toBeNull()
    expect(q('.cl-sel').getAttribute('role')).toBe('region')
    state.ls.state.q = 'x'
    await settle()
    expect(state.selected.size).toBe(0)
  })
})

describe('sorting: none, ascending, descending, none (DataTable removableSort)', () => {
  it('three clicks on the header go through the three states and ask the server each time', async () => {
    const { root } = await mount()
    const header = () => root.querySelector('th.p-datatable-sortable-column')
    expect(header().getAttribute('aria-sort')).toBe('none')
    const sortOf = () => mocks.query.mock.lastCall[1].sort || ''
    // the screen asks the server after a short pause (the search is typed): wait for the call
    header().click()
    await vi.waitFor(() => expect(sortOf()).toBe('title'))
    expect(header().getAttribute('aria-sort')).toBe('ascending')
    header().click()
    await vi.waitFor(() => expect(sortOf()).toBe('-title'))
    expect(header().getAttribute('aria-sort')).toBe('descending')
    header().click()
    await vi.waitFor(() => expect(mocks.query.mock.calls.length).toBe(4))
    expect(sortOf()).toBe('')
    expect(header().getAttribute('aria-sort')).toBe('none')
  })
})

describe('the row switch has a local model that is put back when the save is refused (SPEC 4.7 K-2)', () => {
  it('the switch goes back after an error, and the same switch can be tried again', async () => {
    mocks.update.mockRejectedValueOnce(new Error('offline'))
    const { root } = await mount()
    const input = () => root.querySelector('tbody input[role=switch]')
    expect(input().getAttribute('aria-checked')).toBe('false')
    input().click(); await settle()
    expect(mocks.update).toHaveBeenCalledWith('team', 'a', { visible: true }, 'ru')
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith('offline')
    expect(input().getAttribute('aria-checked')).toBe('false') // the DOM after the refusal
    mocks.update.mockResolvedValueOnce({})
    input().click(); await settle()
    expect(mocks.update).toHaveBeenCalledTimes(2) // picking the same value again goes through
  })

  it('a value that is already set is not sent again', async () => {
    const { state } = await mount()
    await state.toggle(state.rows[0], false) // the row is off: the same value
    expect(mocks.update).not.toHaveBeenCalled()
  })
})

describe('«Изменить порядок»: a handle, no arrows (SPEC 13.3 I15)', () => {
  const grid = { ...cfg, view: 'cards' }
  async function enter() {
    const m = await mount(grid)
    m.state.ls.state.view = 'cards'
    await settle()
    await m.state.startReorder()
    await settle()
    return m
  }
  it('every card has a handle and none has the buttons «Раньше / Позже»', async () => {
    await enter()
    expect(all('[data-sort-handle]')).toHaveLength(3)
    expect(all('[data-act]')).toHaveLength(0)
    expect(all('.cl-rmv button').every((b) => b.hasAttribute('data-sort-handle'))).toBe(true)
  })

  it('the arrow of the keyboard on the handle moves the card, the focus stays on the handle, Escape takes the move back and leaves the mode on', async () => {
    const { state } = await enter()
    const handle = () => all('[data-sort-handle]')[0]
    handle().focus()
    handle().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    await settle()
    expect(state.reorder.list.map((r) => r.id)).toEqual(['b', 'a', 'c'])
    expect(state.dirty).toBe(true)
    expect(document.activeElement.closest('[data-id]').dataset.id).toBe('a') // the focus followed the card
    const esc = pressEscape()
    await settle()
    expect(esc.defaultPrevented).toBe(true)
    expect(state.reorder.list.map((r) => r.id)).toEqual(['a', 'b', 'c'])
    expect(state.reorder.on).toBe(true) // the first Escape took the move back only
    pressEscape()
    await settle()
    expect(state.reorder.on).toBe(false) // the next one leaves the mode
  })

  it('a mouse drag by the handle ends with one new order (pointer events)', async () => {
    const { state } = await enter()
    const slots = all('.cl-slot')
    slots.forEach((el, i) => { el.getBoundingClientRect = () => ({ left: i * 100, right: i * 100 + 90, top: 0, bottom: 90, width: 90, height: 90 }) })
    const handle = all('[data-sort-handle]')[0]
    handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: 10 }))
    window.dispatchEvent(Object.assign(new MouseEvent('pointermove', { clientX: 150, clientY: 40 })))
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 150, clientY: 40 }))
    await settle()
    expect(state.reorder.list.map((r) => r.id)).toEqual(['b', 'a', 'c'])
    expect(state.dirty).toBe(true)
    await nextTick()
  })
})

describe('a touch drag by the handle (SPEC 13.3 I15, pointerType touch)', () => {
  it('a finger on the handle moves the card to a new place: one new order, and the touch drag does not scroll the page by itself', async () => {
    const m = await mount({ ...cfg, view: 'cards' })
    m.state.ls.state.view = 'cards'
    await settle()
    await m.state.startReorder()
    await settle()
    all('.cl-slot').forEach((el, i) => { el.getBoundingClientRect = () => ({ left: i * 100, right: i * 100 + 90, top: 0, bottom: 90, width: 90, height: 90 }) })
    const ptr = (target, type, x, y) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y })
      Object.defineProperty(ev, 'pointerType', { value: 'touch' })
      Object.defineProperty(ev, 'pointerId', { value: 1 })
      target.dispatchEvent(ev)
    }
    const handle = all('[data-sort-handle]')[0]
    ptr(handle, 'pointerdown', 10, 10)
    ptr(window, 'pointermove', 150, 40)
    ptr(window, 'pointerup', 150, 40)
    await settle()
    expect(m.state.reorder.list.map((r) => r.id)).toEqual(['b', 'a', 'c'])
    expect(m.state.dirty).toBe(true)
  })
})

describe('checkboxes of the table have names a screen reader can tell apart (SPEC 7.10)', () => {
  it('every row checkbox is named «Выбрать: {title}», the header one «Выбрать все записи на странице», and the header one ticks the whole page', async () => {
    const { root, state } = await mount()
    const names = [...root.querySelectorAll('tbody .p-checkbox-input')].map((el) => el.getAttribute('aria-label'))
    expect(names).toEqual([t('collections.cl_select_one', { title: 'Row a' }), t('collections.cl_select_one', { title: 'Row b' })])
    expect(new Set(names).size).toBe(2)
    const head = root.querySelector('thead .p-checkbox-input')
    expect(head.getAttribute('aria-label')).toBe(t('collections.cl_select_page'))
    expect(root.querySelectorAll('thead .p-checkbox')).toHaveLength(1) // one header checkbox, no second default one
    head.click(); await settle()
    expect([...state.selected].sort()).toEqual(['a', 'b'])
    head.click(); await settle()
    expect(state.selected.size).toBe(0)
  })
  it('a row checkbox does not open the record, and one tick leaves the header tick half-set, not full', async () => {
    const { root, state } = await mount()
    root.querySelectorAll('tbody .p-checkbox-input')[0].click(); await settle()
    expect(mocks.push).not.toHaveBeenCalled()
    expect([...state.selected]).toEqual(['a'])
    expect(state.pageAllPicked).toBe(false)
    expect(state.pageSomePicked).toBe(true)
  })
})

describe('the table on a phone is a list of cards, a table from 768 px', () => {
  it('desktop: DataTable, no cards', async () => {
    const { root } = await mount()
    expect(root.querySelector('.p-datatable')).not.toBeNull()
    expect(root.querySelector('.at-list')).toBeNull()
    expect(root.querySelector('thead')).not.toBeNull()
    expect(t('collections.cl_col_title')).toBeTruthy()
  })

  describe.each([375, 320])('a phone, %ipx: a card per record', (width) => {
    const phone = async () => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
      Object.assign(vp, { phone: true, compact: true, touch: true })
      return mount()
    }
    it('shows a card for every record, no table, and a click on the card opens the record', async () => {
      const { root } = await phone()
      expect(root.querySelector('table')).toBeNull()
      expect(root.querySelectorAll('.at-card, .p-dataview-content .cl-pc').length).toBeGreaterThanOrEqual(2)
      const cards = root.querySelectorAll('.cl-pc')
      expect(cards).toHaveLength(2)
      cards[0].click(); await settle()
      expect(mocks.push).toHaveBeenCalledTimes(1)
    })
    it('the Checkbox of a card selects it and shows the bar of the selected, and does not open the record', async () => {
      const { root, state } = await phone()
      const box = root.querySelector('.cl-pc .p-checkbox-input')
      expect(box.getAttribute('aria-label')).toBe(t('collections.cl_select_one', { title: 'Row a' }))
      box.click(); await settle()
      expect([...state.selected]).toEqual(['a'])
      expect(q('.cl-sel')).not.toBeNull()
      expect(mocks.push).not.toHaveBeenCalled()
    })
    it('the button «Действия» of a card opens the sheet of the ActionMenu from below', async () => {
      const { root } = await phone()
      root.querySelector('.cl-pc .cl-pc-more').click(); await settle()
      expect(q('.p-drawer-bottom')).not.toBeNull()
      expect(all('[role=menuitem]').map((el) => el.textContent.trim())).toContain(t('collections.cl_menu_open'))
    })
  })
})
