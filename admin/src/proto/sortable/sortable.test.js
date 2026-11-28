// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import Page from './Page.vue'
import SortList from './SortList.vue'
import PhotoGrid from './PhotoGrid.vue'
import FolderTree from './FolderTree.vue'
import { autoScrollDelta, moveNode, zoneOf } from './useSortableList.js'

let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  // layout stub: vertical rows 40px apart (height 36); grid is 2 columns; scroll containers are 0..200
  HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.hasAttribute('data-sort-item')) {
      const sibs = [...this.parentElement.children].filter((c) => c.hasAttribute('data-sort-item'))
      const i = sibs.indexOf(this)
      if (this.classList.contains('sd-photo')) {
        const left = (i % 2) * 150
        const top = Math.floor(i / 2) * 60
        return { left, right: left + 140, top, bottom: top + 56, width: 140, height: 56, x: left, y: top }
      }
      const top = i * 40
      return { left: 0, right: 300, top, bottom: top + 36, width: 300, height: 36, x: 0, y: top }
    }
    if (this.classList.contains('sd-scroll')) return { left: 0, right: 300, top: 0, bottom: 200, width: 300, height: 200, x: 0, y: 0 }
    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
  }
})
afterEach(() => {
  HTMLElement.prototype.getBoundingClientRect = origRect
  mounted?.unmount()
  mounted = null
})

function ptr(target, type, { x = 0, y = 0, pointerType = 'mouse', id = 1, button = 0 } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: id })
  target.dispatchEvent(ev)
  return ev
}
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const order = (el) => [...el.querySelectorAll('[data-sort-item]')].map((n) => n.dataset.id)
const handle = (el, id) => el.querySelector(`[data-id="${id}"] [data-sort-handle]`)

const sections = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: `Sec ${id}` }))

async function mountList(extra = {}) {
  const onChange = vi.fn()
  mounted = await mountProto(SortList, { props: { initial: sections, onChange, ...extra } })
  await flushPromises()
  return { el: mounted.el, onChange }
}

describe('handle markup', () => {
  it('uses a focusable button with pi-bars icon, aria-label and touch-action none', async () => {
    const { el } = await mountList()
    const h = handle(el, 'a')
    expect(h.tagName).toBe('BUTTON')
    expect(h.querySelector('i.pi.pi-bars')).toBeTruthy()
    expect(h.getAttribute('aria-label')).toBe('Reorder Sec a')
    expect(h.style.touchAction).toBe('none')
    expect(el.querySelector('[aria-live="polite"]')).toBeTruthy()
    expect(el.querySelector('[draggable]')).toBeNull() // no HTML5 drag-and-drop
  })
})

describe.each([['mouse'], ['touch'], ['pen']])('pointer drag, pointerType %s', (pointerType) => {
  it('moves the first item below the third (list)', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 10, y: 10, pointerType })
    await nextTick()
    expect(el.querySelector('[data-id="a"]').classList.contains('is-dragging')).toBe(true)
    ptr(window, 'pointermove', { x: 50, y: 90, pointerType }) // inside row index 2 ("c")
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'a', 'd', 'e']) // live preview
    expect(onChange).not.toHaveBeenCalled() // not committed before release
    ptr(window, 'pointerup', { x: 50, y: 90, pointerType })
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'a', 'd', 'e'])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0]).toEqual(['b', 'c', 'a', 'd', 'e'])
    expect(el.querySelector('[data-testid="live"]').textContent).toBe('Sec a moved to position 3 of 5')
  })

  it('moves an item in the photo grid in two dimensions', async () => {
    const photos = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => ({ id, title: id, color: '#ccc' }))
    const onChange = vi.fn()
    mounted = await mountProto(PhotoGrid, { props: { initial: photos, onChange } })
    await flushPromises()
    const el = mounted.el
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
  it('ignores a right mouse button', async () => {
    const { el } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { button: 2 })
    await nextTick()
    expect(el.querySelector('.is-dragging')).toBeNull()
  })

  it('ignores moves from another pointer id', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5, id: 1 })
    ptr(window, 'pointermove', { x: 50, y: 90, id: 2 })
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
    ptr(window, 'pointerup', { id: 1 })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('releasing without moving does not call onChange', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'b'), 'pointerdown', { x: 5, y: 45 })
    ptr(window, 'pointerup', { x: 5, y: 45 })
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
    expect(el.querySelector('.is-dragging')).toBeNull()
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

  it('Escape during a drag restores the order and announces it', async () => {
    const { el, onChange } = await mountList()
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5 })
    ptr(window, 'pointermove', { x: 50, y: 170 }) // row 4
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'd', 'e', 'a'])
    key(document.body, 'Escape')
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(onChange).not.toHaveBeenCalled()
    expect(el.querySelector('[data-testid="live"]').textContent).toBe('Move cancelled, order restored')
    // later release must not commit anything
    ptr(window, 'pointerup', { x: 50, y: 170 })
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('autoscroll', () => {
  it('delta is 0 in the middle and signed near the edges', () => {
    const rect = { top: 0, bottom: 200 }
    expect(autoScrollDelta(rect, 100)).toBe(0)
    expect(autoScrollDelta(rect, 195)).toBeGreaterThan(0)
    expect(autoScrollDelta(rect, 2)).toBeLessThan(0)
  })

  it('scrolls the container while the pointer is held near the bottom edge', async () => {
    const { el } = await mountList()
    const sc = el.querySelector('[data-testid="list-scroll"]')
    sc.scrollTop = 0
    ptr(handle(el, 'a'), 'pointerdown', { x: 5, y: 5 })
    ptr(window, 'pointermove', { x: 50, y: 195 })
    expect(sc.scrollTop).toBeGreaterThan(0)
    const first = sc.scrollTop
    await new Promise((r) => setTimeout(r, 80)) // rAF loop keeps scrolling without more moves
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
    expect(el.querySelector('[data-testid="live"]').textContent).toBe('Sec b moved to position 3 of 5')
    key(handle(el, 'b'), 'ArrowUp')
    key(handle(el, 'b'), 'ArrowUp')
    await nextTick()
    expect(order(el)).toEqual(['b', 'a', 'c', 'd', 'e'])
    expect(el.querySelector('[data-testid="live"]').textContent).toBe('Sec b moved to position 1 of 5')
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

  it('keeps focus on the same handle after a move', async () => {
    const { el } = await mountList()
    const h = handle(el, 'b')
    h.focus()
    key(h, 'ArrowDown')
    await nextTick()
    expect(document.activeElement).toBe(handle(el, 'b'))
  })

  it('Escape after keyboard moves restores the order from before the first move', async () => {
    const { el } = await mountList()
    key(handle(el, 'a'), 'ArrowDown')
    key(handle(el, 'a'), 'ArrowDown')
    await nextTick()
    expect(order(el)).toEqual(['b', 'c', 'a', 'd', 'e'])
    key(handle(el, 'a'), 'Escape')
    await nextTick()
    expect(order(el)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(el.querySelector('[data-testid="live"]').textContent).toBe('Move cancelled, order restored')
  })

  it('unrelated keys are not swallowed', async () => {
    const { el } = await mountList()
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    handle(el, 'a').dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(false)
  })
})

describe('tree helpers', () => {
  const tree = () => [
    { id: 'f1', name: 'Events', children: [{ id: 'f2', name: '2025', children: [] }, { id: 'f3', name: '2026', children: [] }] },
    { id: 'f4', name: 'Press', children: [] },
  ]
  it('zoneOf splits a row in quarters', () => {
    const r = { top: 0, bottom: 40 }
    expect(zoneOf(r, 4)).toBe('before')
    expect(zoneOf(r, 20)).toBe('inside')
    expect(zoneOf(r, 38)).toBe('after')
    expect(zoneOf(r, 4, false)).toBe('before')
    expect(zoneOf(r, 30, false)).toBe('after')
  })
  it('moves before, after and inside; rejects a move into own subtree', () => {
    expect(moveNode(tree(), 'f4', 'f2', 'before')).toMatchObject({ parentId: 'f1', position: 0 })
    expect(moveNode(tree(), 'f2', 'f4', 'after')).toMatchObject({ parentId: null, position: 2 })
    const inside = moveNode(tree(), 'f4', 'f1', 'inside')
    expect(inside).toMatchObject({ parentId: 'f1', position: 2 })
    expect(inside.tree).toHaveLength(1)
    expect(moveNode(tree(), 'f1', 'f2', 'inside')).toBeNull()
    expect(moveNode(tree(), 'f1', 'f1', 'after')).toBeNull()
  })
})

describe('folder tree (V3)', () => {
  const initial = [
    { id: 'f1', name: 'Events', children: [{ id: 'f2', name: '2025' }, { id: 'f3', name: '2026' }] },
    { id: 'f4', name: 'Press' },
    { id: 'f5', name: 'Team' },
  ]
  async function mountTree() {
    const onChange = vi.fn()
    mounted = await mountProto(FolderTree, { props: { initial, onChange } })
    await flushPromises()
    return { el: mounted.el, onChange }
  }
  // rows in order: f1(0) f2(1) f3(2) f4(3) f5(4); row k spans y = 40k .. 40k+36

  it('drops "inside" on the middle of a row and sends parent and position', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f5'), 'pointerdown', { x: 5, y: 165 })
    ptr(window, 'pointermove', { x: 50, y: 40 * 3 + 18 }) // middle of f4
    await nextTick()
    expect(el.querySelector('[data-id="f4"]').classList.contains('inside')).toBe(true)
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).toHaveBeenCalledWith({ id: 'f5', parentId: 'f4', position: 0 })
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
    expect(el.querySelector('[data-id="f5"]').style.marginLeft).toBe('20px')
  })

  it('shows the "before" line on the top quarter and moves there', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f5'), 'pointerdown', { x: 5, y: 165 })
    ptr(window, 'pointermove', { x: 50, y: 40 * 1 + 3 }) // top of f2
    await nextTick()
    expect(el.querySelector('[data-id="f2"] [data-testid="drop-line"]').classList.contains('before')).toBe(true)
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).toHaveBeenCalledWith({ id: 'f5', parentId: 'f1', position: 0 })
  })

  it('"after" on the bottom quarter, touch pointer', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f4'), 'pointerdown', { x: 5, y: 125, pointerType: 'touch' })
    ptr(window, 'pointermove', { x: 50, y: 40 * 2 + 34, pointerType: 'touch' }) // bottom of f3
    await nextTick()
    expect(el.querySelector('[data-testid="drop-line"]').classList.contains('after')).toBe(true)
    ptr(window, 'pointerup', { pointerType: 'touch' })
    await nextTick()
    expect(onChange).toHaveBeenCalledWith({ id: 'f4', parentId: 'f1', position: 2 })
  })

  it('does not allow dropping a folder into its own child; Escape cancels', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f1'), 'pointerdown', { x: 5, y: 5 })
    ptr(window, 'pointermove', { x: 50, y: 40 + 18 }) // middle of own child f2
    await nextTick()
    expect(el.querySelector('[data-testid="drop-line"]')).toBeNull()
    expect(el.querySelector('.inside')).toBeNull()
    ptr(window, 'pointermove', { x: 50, y: 40 * 4 + 18 }) // middle of f5, legal
    await nextTick()
    expect(el.querySelector('[data-id="f5"]').classList.contains('inside')).toBe(true)
    key(document.body, 'Escape')
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
    expect(el.querySelector('.inside')).toBeNull()
    expect(el.querySelector('[data-testid="live"]').textContent).toBe('Move cancelled, order restored')
  })

  it('keyboard: ArrowDown swaps with the next sibling, ArrowRight indents, ArrowLeft outdents, Escape restores', async () => {
    const { el, onChange } = await mountTree()
    key(handle(el, 'f4'), 'ArrowDown')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f5', 'f4'])
    key(handle(el, 'f4'), 'ArrowRight') // into previous sibling f5
    await nextTick()
    expect(onChange).toHaveBeenLastCalledWith({ id: 'f4', parentId: 'f5', position: 0 })
    expect(el.querySelector('[data-testid="live"]').textContent).toBe('Press moved into Team, position 1')
    key(handle(el, 'f4'), 'ArrowLeft')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f5', 'f4'])
    key(handle(el, 'f4'), 'Escape')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
  })

  it('keyboard Home in a sub-folder stays inside that folder', async () => {
    const { el } = await mountTree()
    key(handle(el, 'f3'), 'Home')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f3', 'f2', 'f4', 'f5'])
  })
})

describe('demo page', () => {
  it('renders the three demos with handles', async () => {
    mounted = await mountProto(Page)
    await flushPromises()
    expect(mounted.el.querySelectorAll('[data-sort-handle]').length).toBe(8 + 12 + 7)
    expect(mounted.el.querySelectorAll('i.pi.pi-bars').length).toBe(27)
  })
})
