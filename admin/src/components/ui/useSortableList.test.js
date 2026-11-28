// @vitest-environment jsdom
// SPEC 13.3 I15, 13.6: the shared handle composable for lists and grids. Mouse, finger and pen (pointerType), keyboard on the handle, Escape, aria-live, autoscroll,
// and the Escape rule inside a registered layer (a Drawer): one Escape undoes the move and does not close the layer.
// jsdom has no layout, so getBoundingClientRect is stubbed: rows 40 px apart (height 36), a grid of two columns, scroll boxes 0..200.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import { autoScrollDelta, hitKey, moveItem, useSortableList, zoneOf } from './useSortableList.js'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { makeLower, mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'

let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.hasAttribute('data-sort-item')) {
      const sibs = [...this.parentElement.children].filter((c) => c.hasAttribute('data-sort-item'))
      const i = sibs.indexOf(this)
      if (this.classList.contains('photo')) {
        const left = (i % 2) * 150
        const top = Math.floor(i / 2) * 60
        return { left, right: left + 140, top, bottom: top + 56, width: 140, height: 56, x: left, y: top }
      }
      const top = i * 40
      return { left: 0, right: 300, top, bottom: top + 36, width: 300, height: 36, x: 0, y: top }
    }
    if (this.classList.contains('scroll')) return { left: 0, right: 300, top: 0, bottom: 200, width: 300, height: 200, x: 0, y: 0 }
    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
  }
})
afterEach(async () => {
  HTMLElement.prototype.getBoundingClientRect = origRect
  mounted?.unmount()
  mounted = null
  await resetAll()
})

/** A list or a grid of rows with a handle each, as a screen draws it. */
const SortList = (kind = 'row') => defineComponent({
  props: { initial: { type: Array, required: true }, onChange: { type: Function, default: () => {} } },
  setup(props) {
    const items = ref(props.initial.map((x) => ({ ...x })))
    const scroller = ref(null)
    const sort = useSortableList({ items, scrollEl: scroller, onChange(next) { items.value = next; props.onChange(next.map((x) => x.id)) }, labelOf: (x) => x.title })
    return () => h('div', [
      h('div', { ref: scroller, class: 'scroll', 'data-testid': 'list-scroll' }, sort.rows.value.map((it) => h('div', {
        key: it.id, ref: sort.setItemRef(it.id), class: [kind, { dragging: sort.dragKey.value === it.id }], 'data-sort-item': '', 'data-id': it.id,
      }, [h('button', { type: 'button', ...sort.handleProps(it) }, [h(Icon, { name: 'grip' })]), h('span', it.title)]))),
      h('div', { role: 'status', 'aria-live': 'polite', 'data-testid': 'live' }, sort.liveMessage.value),
    ])
  },
})

function ptr(target, type, { x = 0, y = 0, pointerType = 'mouse', id = 1, button = 0 } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: id })
  target.dispatchEvent(ev)
  return ev
}
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true }))
const order = (el) => [...el.querySelectorAll('[data-sort-item]')].map((n) => n.dataset.id)
const handle = (el, id) => el.querySelector(`[data-id="${id}"] [data-sort-handle]`)
const live = (el) => el.querySelector('[data-testid="live"]').textContent
const sections = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: `Sec ${id}` }))
const where = (name, place, total) => t('ui.sort_moved', { name, place, total })

async function mountList(extra = {}, kind = 'row', initial = sections) {
  const onChange = vi.fn()
  mounted = await mountWithPrimeVue(SortList(kind), { props: { initial, onChange, ...extra } })
  await nextTick()
  return { el: mounted.root, onChange }
}

describe('the handle', () => {
  it('is a focusable button with the grip icon, a name, touch-action none, and there is no HTML5 drag-and-drop', async () => {
    const { el } = await mountList()
    const hd = handle(el, 'a')
    expect(hd.tagName).toBe('BUTTON')
    expect(hd.querySelector('i.pi.pi-bars')).toBeTruthy()
    expect(hd.getAttribute('aria-label')).toBe(t('ui.sort_handle_label', { name: 'Sec a' }))
    expect(hd.getAttribute('aria-roledescription')).toBe(t('ui.sort_roledescription'))
    expect(hd.style.touchAction).toBe('none')
    expect(el.querySelector('[aria-live="polite"]')).toBeTruthy()
    expect(el.querySelector('[draggable]')).toBeNull()
  })
})

describe.each([['mouse'], ['touch'], ['pen']])('pointer drag, pointerType %s', (pointerType) => {
  it('moves the first item below the third (list): live preview, one onChange on release, announced', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 10, y: 10, pointerType })
    await nextTick()
    expect(el.querySelector('[data-id="a"]').classList.contains('dragging')).toBe(true)
    expect(live(el)).toBe(t('ui.sort_grabbed', { name: 'Sec a', place: 1, total: 5 }))
    ptr(window, 'pointermove', { x: 50, y: 90, pointerType }) // inside row index 2 ("c")
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'a', 'd', 'e']) // live preview
    expect(onChange).not.toHaveBeenCalled() // not committed before release
    ptr(window, 'pointerup', { x: 50, y: 90, pointerType })
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'a', 'd', 'e'])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0]).toEqual(['b', 'c', 'a', 'd', 'e'])
    expect(live(el)).toBe(where('Sec a', 3, 5))
  })

  it('moves an item in a photo grid in two dimensions', async () => {
    const photos = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => ({ id, title: id }))
    const { el, onChange } = await mountList({}, 'photo', photos)
    ptr(handle(el, 'p1'), 'pointerdown', { x: 10, y: 10, pointerType })
    ptr(window, 'pointermove', { x: 200, y: 130, pointerType }) // column 2, row 3 = index 5
    await nextTick()
    ptr(window, 'pointerup', { pointerType })
    await nextTick()
    expect(onChange.mock.calls[0][0]).toEqual(['p2', 'p3', 'p4', 'p5', 'p6', 'p1'])
    expect(order(el)).toEqual(['p2', 'p3', 'p4', 'p5', 'p6', 'p1'])
  })
})

describe('pointer edge cases', () => {
  it('ignores the right mouse button', async () => {
    const { el } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { button: 2 })
    await nextTick()
    expect(el.querySelector('.dragging')).toBeNull()
  })

  it('ignores moves and the release of another pointer id', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5, id: 1 })
    ptr(window, 'pointermove', { x: 50, y: 90, id: 2 })
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
    ptr(window, 'pointerup', { id: 2 })
    expect(el.querySelector('.dragging')).not.toBeNull() // still dragging with pointer 1
    ptr(window, 'pointerup', { id: 1 })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('releasing without moving does not call onChange', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'b'), 'pointerdown', { x: 5, y: 45 })
    ptr(window, 'pointerup', { x: 5, y: 45 })
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
    expect(el.querySelector('.dragging')).toBeNull()
  })

  it('pointercancel restores the order', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5, pointerType: 'touch' })
    ptr(window, 'pointermove', { x: 50, y: 90, pointerType: 'touch' })
    await nextTick()
    ptr(window, 'pointercancel', { pointerType: 'touch' })
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('Escape during a drag restores the order, announces it and takes the key (defaultPrevented); a later release commits nothing', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5 })
    ptr(window, 'pointermove', { x: 50, y: 170 }) // row 4
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'd', 'e', 'a'])
    const esc = pressEscape(document.body)
    await nextTick()
    expect(esc.defaultPrevented).toBe(true)
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(onChange).not.toHaveBeenCalled()
    expect(live(el)).toBe(t('ui.sort_cancelled'))
    ptr(window, 'pointerup', { x: 50, y: 170 })
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('a second pointerdown while a drag lasts is ignored; unmounting during a drag removes the window listeners', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5, id: 1 })
    ptr(handle(el, 'c'), 'pointerdown', { x: 5, y: 85, id: 2 })
    await nextTick()
    expect(el.querySelectorAll('.dragging')).toHaveLength(1)
    expect(el.querySelector('[data-id="a"]').classList.contains('dragging')).toBe(true)
    mounted.unmount()
    mounted = null
    ptr(window, 'pointermove', { x: 50, y: 90, id: 1 })
    ptr(window, 'pointerup', { id: 1 })
    expect(onChange).not.toHaveBeenCalled()
    const esc = pressEscape(document.body)
    expect(esc.defaultPrevented).toBe(false) // no listener of the dead drag is left
  })
})

describe('autoscroll', () => {
  it('delta is 0 in the middle and signed near the edges', () => {
    const rect = { top: 0, bottom: 200 }
    expect(autoScrollDelta(rect, 100)).toBe(0)
    expect(autoScrollDelta(rect, 195)).toBeGreaterThan(0)
    expect(autoScrollDelta(rect, 2)).toBeLessThan(0)
  })

  it('scrolls the container while the pointer is held near the bottom edge, and stops on release', async () => {
    const { el } = await mountList()
    const sc = el.querySelector('[data-testid="list-scroll"]')
    sc.scrollTop = 0
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5 })
    ptr(window, 'pointermove', { x: 50, y: 195 })
    expect(sc.scrollTop).toBeGreaterThan(0)
    const first = sc.scrollTop
    await new Promise((r) => setTimeout(r, 80)) // the rAF loop keeps scrolling without more moves
    expect(sc.scrollTop).toBeGreaterThan(first)
    ptr(window, 'pointerup', { x: 50, y: 195 })
    const stopped = sc.scrollTop
    await new Promise((r) => setTimeout(r, 60))
    expect(sc.scrollTop).toBe(stopped)
  })

  it('scrolls up near the top edge', async () => {
    const { el } = await mountList()
    const sc = el.querySelector('[data-testid="list-scroll"]')
    sc.scrollTop = 100
    ptr(handle(el, 'e'), 'pointerdown', { x: 5, y: 165 })
    ptr(window, 'pointermove', { x: 50, y: 3 })
    expect(sc.scrollTop).toBeLessThan(100)
    ptr(window, 'pointerup')
  })
})

describe('keyboard on the handle', () => {
  it('ArrowDown / ArrowUp move one position and announce the new place', async () => {
    const { el, onChange } = await mountList()
    key(handle(el, 'b'), 'ArrowDown')
    await nextTick()
    expect(order(el)).toEqual(['a', 'c', 'b', 'd', 'e'])
    expect(onChange).toHaveBeenLastCalledWith(['a', 'c', 'b', 'd', 'e'])
    expect(live(el)).toBe(where('Sec b', 3, 5))
    key(handle(el, 'b'), 'ArrowUp')
    key(handle(el, 'b'), 'ArrowUp')
    await nextTick()
    expect(order(el)).toEqual(['b', 'a', 'c', 'd', 'e'])
    expect(live(el)).toBe(where('Sec b', 1, 5))
  })

  it('ArrowLeft / ArrowRight work like Up / Down (a grid has no vertical order)', async () => {
    const { el } = await mountList()
    key(handle(el, 'b'), 'ArrowRight')
    await nextTick()
    expect(order(el)).toEqual(['a', 'c', 'b', 'd', 'e'])
    key(handle(el, 'b'), 'ArrowLeft')
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('stays at the edges without calling onChange', async () => {
    const { el, onChange } = await mountList()
    key(handle(el, 'a'), 'ArrowUp')
    key(handle(el, 'e'), 'ArrowDown')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('Home / End jump to the ends', async () => {
    const { el } = await mountList()
    key(handle(el, 'c'), 'End')
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'd', 'e', 'c'])
    key(handle(el, 'c'), 'Home')
    await nextTick()
    expect(order(el)).toEqual(['c', 'a', 'b', 'd', 'e'])
  })

  it('the focus stays on the same handle after a move', async () => {
    const { el } = await mountList()
    const hd = handle(el, 'b')
    hd.focus()
    key(hd, 'ArrowDown')
    await nextTick()
    expect(document.activeElement).toBe(handle(el, 'b'))
  })

  it('Escape after keyboard moves restores the order from before the first move', async () => {
    const { el, onChange } = await mountList()
    key(handle(el, 'a'), 'ArrowDown')
    key(handle(el, 'a'), 'ArrowDown')
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'a', 'd', 'e'])
    key(handle(el, 'a'), 'Escape')
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(onChange).toHaveBeenLastCalledWith(['a', 'b', 'c', 'd', 'e'])
    expect(live(el)).toBe(t('ui.sort_cancelled'))
  })

  it('unrelated keys (Tab, Enter) are not swallowed', async () => {
    const { el } = await mountList()
    for (const k of ['Tab', 'Enter', ' ']) {
      const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
      handle(el, 'a').dispatchEvent(ev)
      expect(ev.defaultPrevented, k).toBe(false)
    }
  })
})

describe('own messages and the pure helpers', () => {
  it('options.messages replace the texts', async () => {
    const C = defineComponent({
      setup() {
        const items = ref([{ id: 1 }, { id: 2 }])
        const sort = useSortableList({ items, onChange: (n) => { items.value = n }, messages: { moved: (name, place, total) => `moved ${name} ${place}/${total}` } })
        return () => h('div', [...sort.rows.value.map((it) => h('div', { key: it.id, 'data-sort-item': '', 'data-id': it.id }, [h('button', { ...sort.handleProps(it) }, 'h')])), h('p', { id: 'live' }, sort.liveMessage.value)])
      },
    })
    mounted = await mountWithPrimeVue(C)
    key(mounted.root.querySelector('[data-id="1"] button'), 'ArrowDown')
    await nextTick()
    expect(mounted.root.querySelector('#live').textContent).toBe('moved 1 2/2')
  })

  it('moveItem, zoneOf and hitKey', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    const r = { top: 0, bottom: 40 }
    expect(zoneOf(r, 4)).toBe('before')
    expect(zoneOf(r, 20)).toBe('inside')
    expect(zoneOf(r, 38)).toBe('after')
    expect(zoneOf(r, 4, false)).toBe('before')
    expect(zoneOf(r, 30, false)).toBe('after')
    const els = new Map([['a', { getBoundingClientRect: () => ({ left: 0, right: 10, top: 0, bottom: 10 }) }], ['b', { getBoundingClientRect: () => ({ left: 0, right: 10, top: 20, bottom: 30 }) }]])
    expect(hitKey(els, ['a', 'b'], 5, 25)).toBe('b') // under the point
    expect(hitKey(els, ['a', 'b'], 5, 14)).toBe('a') // nearest by the centre
    expect(hitKey(new Map(), ['a'], 0, 0)).toBeNull()
  })
})

describe('inside a layer registered with useLayer (a Drawer of a screen)', () => {
  const drawerList = () => [h(SortList('row'), { initial: ['a', 'b', 'c', 'd'].map((id) => ({ id, title: `Sec ${id}` })) })]
  const dOrder = () => [...document.querySelectorAll('.p-drawer [data-sort-item]')].map((n) => n.dataset.id)
  const dHandle = (id) => document.querySelector(`.p-drawer [data-id="${id}"] [data-sort-handle]`)
  async function openDrawer() {
    const state = { open: ref(false) }
    const closed = vi.fn()
    const Lower = makeLower('drawer', state, { onClose: closed, content: drawerList })
    mounted = await mountRender(() => [h('button', { id: 'opener' }, 'Open'), h(Lower)])
    state.open.value = true
    await settle()
    return { state, closed }
  }

  it('control: Escape with nothing to undo closes the Drawer', async () => {
    const { state, closed } = await openDrawer()
    pressEscape(dHandle('a'))
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })

  it('Escape during a pointer drag restores the order and the Drawer stays open; the next Escape closes it', async () => {
    const { state, closed } = await openDrawer()
    ptr(dHandle('a'), 'pointerdown', { x: 10, y: 10 })
    ptr(window, 'pointermove', { x: 50, y: 90 }) // over row c
    await settle()
    expect(dOrder()).toEqual(['b', 'c', 'a', 'd'])
    const first = pressEscape(dHandle('a'))
    await settle()
    expect(first.defaultPrevented).toBe(true)
    expect(dOrder()).toEqual(['a', 'b', 'c', 'd'])
    expect(closed).not.toHaveBeenCalled()
    expect(state.open.value).toBe(true)
    ptr(window, 'pointerup', { x: 50, y: 90 }) // the release after the cancel commits nothing
    await settle()
    expect(dOrder()).toEqual(['a', 'b', 'c', 'd'])
    pressEscape(dHandle('a'))
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })

  it('Escape after keyboard moves undoes them and the Drawer stays open; then the next Escape closes it', async () => {
    const { state, closed } = await openDrawer()
    dHandle('a').focus()
    key(dHandle('a'), 'ArrowDown')
    key(dHandle('a'), 'ArrowDown')
    await settle()
    expect(dOrder()).toEqual(['b', 'c', 'a', 'd'])
    const esc = pressEscape(dHandle('a'))
    await settle()
    expect(esc.defaultPrevented).toBe(true)
    expect(dOrder()).toEqual(['a', 'b', 'c', 'd'])
    expect(closed).not.toHaveBeenCalled()
    expect(state.open.value).toBe(true)
    pressEscape(dHandle('a')) // nothing left to undo: now the layer closes
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('after the focus left the handle the moves can no longer be undone: Escape closes the Drawer', async () => {
    const { state, closed } = await openDrawer()
    dHandle('a').focus()
    key(dHandle('a'), 'ArrowDown')
    dHandle('a').blur()
    await settle()
    pressEscape(document.body)
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })
})
