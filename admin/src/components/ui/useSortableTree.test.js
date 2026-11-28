// @vitest-environment jsdom
// SPEC 13.3 I15, 13.4 В3, 13.6: the shared handle composable for trees (structure of the editor, media folders). Zones before / inside / after, mouse, finger and pen,
// keyboard on the handle and Alt + arrows on a row, Escape, aria-live, the refusal to drop a node into its own branch.
// jsdom has no layout, so getBoundingClientRect is stubbed: rows in display order 40 px apart (height 36).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flattenTree, isDescendant, moveNode, placeNode, useSortableTree } from './useSortableTree.js'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll } from '@/test/overlayKit.js'

let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.hasAttribute('data-sort-item')) {
      const i = [...this.closest('.tree').querySelectorAll('[data-sort-item]')].indexOf(this)
      return { left: 0, right: 300, top: i * 40, bottom: i * 40 + 36, width: 300, height: 36, x: 0, y: i * 40 }
    }
    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
  }
})
afterEach(async () => {
  HTMLElement.prototype.getBoundingClientRect = origRect
  mounted?.unmount()
  mounted = null
  await resetAll()
})

const initial = () => [
  { id: 'f1', name: 'Events', children: [{ id: 'f2', name: '2025', children: [] }, { id: 'f3', name: '2026', children: [] }] },
  { id: 'f4', name: 'Press', children: [] },
  { id: 'f5', name: 'Team', children: [] },
]

/** Rows in display order with a handle each; rowProps on the row for the Alt + arrows. `rowKeys: true` makes the handle a non-tab-stop, as in a Tree row. */
const SortTree = defineComponent({
  props: { onChange: { type: Function, default: () => {} }, onRestore: { type: Function, default: () => {} }, canNest: { type: Function, default: undefined }, resolveDrop: { type: Function, default: undefined }, messages: { type: Object, default: undefined } },
  setup(props) {
    const tree = ref(initial())
    const sort = useSortableTree({
      tree,
      canNest: props.canNest,
      resolveDrop: props.resolveDrop,
      messages: props.messages,
      onChange(next, move) {
        tree.value = next
        if (move) props.onChange(move)
        else props.onRestore(next)
      },
    })
    return () => h('div', { class: 'tree' }, [
      ...sort.rows.value.map(({ node, depth }) => h('div', {
        key: node.id, ref: sort.setItemRef(node.id), tabindex: 0, 'data-sort-item': '', 'data-id': node.id, style: { marginLeft: `${depth * 20}px` },
        class: [{ dragging: sort.dragId.value === node.id, [`mark-${sort.drop.value?.id === node.id ? sort.drop.value.zone : ''}`]: sort.drop.value?.id === node.id }],
        ...sort.rowProps(node),
      }, [h('button', { type: 'button', tabindex: -1, ...sort.handleProps(node) }, 'grip'), h('span', node.name)])),
      h('div', { role: 'status', 'aria-live': 'polite', 'data-testid': 'live' }, sort.liveMessage.value),
    ])
  },
})

function ptr(target, type, { x = 0, y = 0, pointerType = 'mouse', id = 1 } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: id })
  target.dispatchEvent(ev)
}
const key = (el, k, extra = {}) => { const ev = new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true, ...extra }); el.dispatchEvent(ev); return ev }
const order = (el) => [...el.querySelectorAll('[data-sort-item]')].map((n) => n.dataset.id)
const handle = (el, id) => el.querySelector(`[data-id="${id}"] [data-sort-handle]`)
const row = (el, id) => el.querySelector(`[data-id="${id}"]`)
const live = (el) => el.querySelector('[data-testid="live"]').textContent
async function mountTree(props = {}) {
  const onChange = vi.fn()
  const onRestore = vi.fn()
  mounted = await mountWithPrimeVue(SortTree, { props: { onChange, onRestore, ...props } })
  await nextTick()
  return { el: mounted.root, onChange, onRestore }
}
// rows in order: f1(0) f2(1) f3(2) f4(3) f5(4); row k spans y = 40k .. 40k+36

describe('the pure helpers', () => {
  it('flattenTree gives display order with parent, index and depth', () => {
    expect(flattenTree(initial()).map((r) => [r.node.id, r.parentId, r.index, r.depth])).toEqual([['f1', null, 0, 0], ['f2', 'f1', 0, 1], ['f3', 'f1', 1, 1], ['f4', null, 1, 0], ['f5', null, 2, 0]])
  })

  it('moves before, after and inside, returns a copy, and refuses a move into the own branch or onto itself', () => {
    const tree = initial()
    expect(moveNode(tree, 'f4', 'f2', 'before')).toMatchObject({ parentId: 'f1', position: 0 })
    expect(moveNode(tree, 'f2', 'f4', 'after')).toMatchObject({ parentId: null, position: 2 })
    const inside = moveNode(tree, 'f4', 'f1', 'inside')
    expect(inside).toMatchObject({ parentId: 'f1', position: 2 })
    expect(inside.tree).toHaveLength(2)
    expect(tree).toHaveLength(3) // the original is untouched
    expect(moveNode(tree, 'f1', 'f2', 'inside')).toBeNull()
    expect(moveNode(tree, 'f1', 'f1', 'after')).toBeNull()
    expect(moveNode(tree, 'nope', 'f1', 'after')).toBeNull()
    expect(isDescendant(tree, 'f1', 'f3')).toBe(true)
    expect(isDescendant(tree, 'f4', 'f1')).toBe(false)
  })
})

describe('placeNode', () => {
  it('puts a node at a final index under a parent or at the top level, returns a copy, refuses its own branch and an unknown parent', () => {
    const tree = initial()
    expect(placeNode(tree, 'f4', 'f1', 0)).toMatchObject({ parentId: 'f1', position: 0 })
    expect(flattenTree(placeNode(tree, 'f4', 'f1', 0).tree).map((r) => r.node.id)).toEqual(['f1', 'f4', 'f2', 'f3', 'f5'])
    expect(placeNode(tree, 'f3', 'f1', 0)).toMatchObject({ parentId: 'f1', position: 0 }) // the index is the final one: among its own brothers too
    expect(flattenTree(placeNode(tree, 'f3', 'f1', 0).tree).map((r) => r.node.id)).toEqual(['f1', 'f3', 'f2', 'f4', 'f5'])
    expect(placeNode(tree, 'f2', null, 9)).toMatchObject({ parentId: null, position: 3 }) // past the end: the last place
    expect(tree).toHaveLength(3)
    expect(placeNode(tree, 'f1', 'f2', 0)).toBeNull()
    expect(placeNode(tree, 'f1', 'f1', 0)).toBeNull()
    expect(placeNode(tree, 'f4', 'nope', 0)).toBeNull()
  })
})

describe('resolveDrop: the owner names the place a drop lands on', () => {
  // as SortableTree does for an open branch: the bottom quarter of f1 (it has children) is its first child, not the place after it
  const firstChild = (drop) => (drop.zone === 'after' && drop.id === 'f1' ? { parentId: 'f1', position: 0 } : null)

  it('a drop whose plain zone is the place the node already stands on goes to the resolved place (the next brother onto the bottom of an open branch)', async () => {
    const { el, onChange } = await mountTree({ resolveDrop: firstChild })
    ptr(handle(el, 'f4'), 'pointerdown', { x: 5, y: 125 })
    ptr(window, 'pointermove', { x: 50, y: 34 }) // the bottom of f1: plainly «after f1», where f4 already is
    await nextTick()
    expect(row(el, 'f1').classList.contains('mark-after')).toBe(true)
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ id: 'f4', parentId: 'f1', position: 0 })
    expect(order(el)).toEqual(['f1', 'f4', 'f2', 'f3', 'f5'])
    expect(live(el)).toBe(t('ui.tree_at_parent', { name: 'Press', parent: 'Events', place: 1, total: 3 }))
  })

  it('a node from further away lands on the resolved place too; landing(id, drop) answers the same place while dragging', async () => {
    let sortLanding = null
    const { el, onChange } = await mountTree({ resolveDrop: (drop, place) => { sortLanding = place; return firstChild(drop) } })
    ptr(handle(el, 'f5'), 'pointerdown', { x: 5, y: 165 })
    ptr(window, 'pointermove', { x: 50, y: 34 })
    await nextTick()
    ptr(window, 'pointerup')
    await nextTick()
    expect(sortLanding).toEqual({ parentId: null, position: 1 }) // the plain place is handed in
    expect(onChange).toHaveBeenCalledWith({ id: 'f5', parentId: 'f1', position: 0 })
  })

  it('the resolved place where the node already stands sends nothing; no answer keeps the plain zone', async () => {
    const { el, onChange } = await mountTree({ resolveDrop: firstChild })
    ptr(handle(el, 'f2'), 'pointerdown', { x: 5, y: 45 })
    ptr(window, 'pointermove', { x: 50, y: 34 }) // the bottom of f1 = the first child of f1, where f2 already is
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
    ptr(handle(el, 'f2'), 'pointerdown', { x: 5, y: 45 })
    ptr(window, 'pointermove', { x: 50, y: 40 * 4 + 34 }) // the bottom of f5: the resolver says nothing
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).toHaveBeenCalledWith({ id: 'f2', parentId: null, position: 3 })
  })

  it('the keyboard is not asked: ArrowDown still swaps with the next brother', async () => {
    const resolveDrop = vi.fn(firstChild)
    const { el, onChange } = await mountTree({ resolveDrop })
    key(handle(el, 'f1'), 'ArrowDown')
    await nextTick()
    expect(onChange).toHaveBeenLastCalledWith({ id: 'f1', parentId: null, position: 1 })
    expect(order(el)).toEqual(['f4', 'f1', 'f2', 'f3', 'f5'])
    expect(resolveDrop).not.toHaveBeenCalled()
  })
})

describe.each([['mouse'], ['touch'], ['pen']])('pointer drag, pointerType %s', (pointerType) => {
  it('drops "inside" on the middle of a row: the mark while holding, then { id, parentId, position }', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f5'), 'pointerdown', { x: 5, y: 165, pointerType })
    ptr(window, 'pointermove', { x: 50, y: 40 * 3 + 18, pointerType }) // the middle of f4
    await nextTick()
    expect(row(el, 'f4').classList.contains('mark-inside')).toBe(true)
    ptr(window, 'pointerup', { pointerType })
    await nextTick()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ id: 'f5', parentId: 'f4', position: 0 })
    expect(row(el, 'f5').style.marginLeft).toBe('20px')
    expect(live(el)).toBe(t('ui.tree_at_parent', { name: 'Team', parent: 'Press', place: 1, total: 1 }))
  })

  it('the top quarter shows the "before" mark and moves there', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f5'), 'pointerdown', { x: 5, y: 165, pointerType })
    ptr(window, 'pointermove', { x: 50, y: 40 * 1 + 3, pointerType }) // the top of f2
    await nextTick()
    expect(row(el, 'f2').classList.contains('mark-before')).toBe(true)
    ptr(window, 'pointerup', { pointerType })
    await nextTick()
    expect(onChange).toHaveBeenCalledWith({ id: 'f5', parentId: 'f1', position: 0 })
  })

  it('the bottom quarter shows the "after" mark and moves there; to the top level it is announced as such', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f2'), 'pointerdown', { x: 5, y: 45, pointerType })
    ptr(window, 'pointermove', { x: 50, y: 40 * 4 + 34, pointerType }) // the bottom of f5
    await nextTick()
    expect(row(el, 'f5').classList.contains('mark-after')).toBe(true)
    ptr(window, 'pointerup', { pointerType })
    await nextTick()
    expect(onChange).toHaveBeenCalledWith({ id: 'f2', parentId: null, position: 3 })
    expect(live(el)).toBe(t('ui.tree_at_top', { name: '2025', place: 4, total: 4 }))
  })

  it('a node cannot go into its own branch (no mark); Escape cancels the whole drag and announces it', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f1'), 'pointerdown', { x: 5, y: 5, pointerType })
    ptr(window, 'pointermove', { x: 50, y: 40 + 18, pointerType }) // the middle of its own child f2
    await nextTick()
    expect(el.querySelector('[class*="mark-"]:not(.mark-)')).toBeNull()
    ptr(window, 'pointermove', { x: 50, y: 40 * 4 + 18, pointerType }) // the middle of f5, legal
    await nextTick()
    expect(row(el, 'f5').classList.contains('mark-inside')).toBe(true)
    const esc = pressEscape(document.body)
    ptr(window, 'pointerup', { pointerType })
    await nextTick()
    expect(esc.defaultPrevented).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expect(el.querySelector('.mark-inside')).toBeNull()
    expect(live(el)).toBe(t('ui.sort_cancelled'))
  })

  it('releasing over nothing and onto itself changes nothing', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f4'), 'pointerdown', { x: 5, y: 125, pointerType })
    ptr(window, 'pointermove', { x: 50, y: 128, pointerType }) // over itself
    ptr(window, 'pointerup', { pointerType })
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('canNest', () => {
  it('a node that cannot hold children has halves (before / after) instead of quarters, and the keyboard cannot nest into it', async () => {
    const { el, onChange } = await mountTree({ canNest: (node) => !['f4', 'f5'].includes(node.id) })
    ptr(handle(el, 'f4'), 'pointerdown', { x: 5, y: 125 })
    ptr(window, 'pointermove', { x: 50, y: 40 * 4 + 18 }) // the middle of f5, which cannot nest: the lower half means after
    await nextTick()
    expect(row(el, 'f5').classList.contains('mark-after')).toBe(true)
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).toHaveBeenCalledWith({ id: 'f4', parentId: null, position: 2 })
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f5', 'f4'])
    onChange.mockClear()
    key(handle(el, 'f4'), 'ArrowRight') // the brother above is f5
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('a drop where the node already stood', () => {
  it('sends nothing: after the brother above, or before the brother below', async () => {
    const { el, onChange } = await mountTree()
    ptr(handle(el, 'f5'), 'pointerdown', { x: 5, y: 165 })
    ptr(window, 'pointermove', { x: 50, y: 40 * 3 + 34 }) // the bottom of f4: after f4, where f5 already is
    await nextTick()
    expect(row(el, 'f4').classList.contains('mark-after')).toBe(true)
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
    ptr(handle(el, 'f4'), 'pointerdown', { x: 5, y: 125 })
    ptr(window, 'pointermove', { x: 50, y: 40 * 4 + 3 }) // the top of f5: before f5, where f4 already is
    await nextTick()
    ptr(window, 'pointerup')
    await nextTick()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('keyboard on the handle', () => {
  it('ArrowDown swaps with the next brother, ArrowRight nests into the brother above, ArrowLeft takes out after the parent, Escape restores', async () => {
    const { el, onChange, onRestore } = await mountTree()
    key(handle(el, 'f4'), 'ArrowDown')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f5', 'f4'])
    key(handle(el, 'f4'), 'ArrowRight')
    await nextTick()
    expect(onChange).toHaveBeenLastCalledWith({ id: 'f4', parentId: 'f5', position: 0 })
    expect(live(el)).toBe(t('ui.tree_at_parent', { name: 'Press', parent: 'Team', place: 1, total: 1 }))
    key(handle(el, 'f4'), 'ArrowLeft')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f5', 'f4'])
    key(handle(el, 'f4'), 'Escape')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
    expect(onRestore).toHaveBeenCalledTimes(1)
    expect(live(el)).toBe(t('ui.sort_cancelled'))
  })

  it('Home and End go to the ends among the brothers only', async () => {
    const { el } = await mountTree()
    key(handle(el, 'f3'), 'Home')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f3', 'f2', 'f4', 'f5'])
    key(handle(el, 'f3'), 'End')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
  })

  it('does nothing at the edges, at the top level for ArrowLeft, and with nothing above for ArrowRight', async () => {
    const { el, onChange } = await mountTree()
    key(handle(el, 'f1'), 'ArrowUp')
    key(handle(el, 'f5'), 'ArrowDown')
    key(handle(el, 'f1'), 'ArrowLeft')
    key(handle(el, 'f1'), 'ArrowRight')
    key(handle(el, 'f2'), 'ArrowRight') // the first child: no brother above
    expect(onChange).not.toHaveBeenCalled()
  })

  it('unrelated keys are not swallowed', async () => {
    const { el } = await mountTree()
    for (const k of ['Tab', 'Enter', ' ']) expect(key(handle(el, 'f1'), k).defaultPrevented, k).toBe(false)
  })

  it('the handle is described for a screen reader and does not scroll the page under a finger', async () => {
    const { el } = await mountTree()
    const hd = handle(el, 'f1')
    expect(hd.getAttribute('aria-label')).toBe(t('ui.tree_grip_label', { name: 'Events' }))
    expect(hd.getAttribute('aria-roledescription')).toBe(t('ui.sort_roledescription'))
    expect(hd.style.touchAction).toBe('none')
  })
})

describe('Alt + arrows on a focused row (the handle is not a tab stop)', () => {
  it('Alt + ArrowDown moves the node, Alt + ArrowRight nests, Alt + ArrowLeft takes out; plain arrows on the row are left to the Tree', async () => {
    const { el, onChange } = await mountTree()
    const plain = key(row(el, 'f4'), 'ArrowDown')
    expect(plain.defaultPrevented).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
    key(row(el, 'f4'), 'ArrowDown', { altKey: true })
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f5', 'f4'])
    key(row(el, 'f4'), 'ArrowRight', { altKey: true })
    await nextTick()
    expect(onChange).toHaveBeenLastCalledWith({ id: 'f4', parentId: 'f5', position: 0 })
    key(row(el, 'f4'), 'ArrowLeft', { altKey: true })
    await nextTick()
    expect(onChange).toHaveBeenLastCalledWith({ id: 'f4', parentId: null, position: 2 }) // right after its former parent f5
  })

  it('Escape on the row undoes the Alt moves; the focus leaving the row ends the undo window', async () => {
    const { el, onRestore } = await mountTree()
    key(row(el, 'f4'), 'ArrowUp', { altKey: true })
    await nextTick()
    expect(order(el)).toEqual(['f4', 'f1', 'f2', 'f3', 'f5'])
    key(row(el, 'f4'), 'Escape')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
    expect(onRestore).toHaveBeenCalledTimes(1)
    key(row(el, 'f4'), 'ArrowUp', { altKey: true })
    row(el, 'f4').dispatchEvent(new FocusEvent('blur'))
    await new Promise((r) => setTimeout(r, 0))
    const esc = pressEscape(document.body)
    expect(esc.defaultPrevented).toBe(false) // nothing to undo: the layer (if any) may close
  })

  it('a blur that Chrome sends while the moved row is redrawn keeps the undo when the focus is back on the same node', async () => {
    const { el, onRestore } = await mountTree()
    row(el, 'f4').focus()
    key(row(el, 'f4'), 'ArrowUp', { altKey: true })
    await nextTick()
    row(el, 'f4').dispatchEvent(new FocusEvent('blur'))
    row(el, 'f4').focus()
    await new Promise((r) => setTimeout(r, 0))
    key(row(el, 'f4'), 'Escape')
    await nextTick()
    expect(order(el)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
    expect(onRestore).toHaveBeenCalledTimes(1)
  })

  it('a field inside the row keeps its own Alt + arrows', async () => {
    const { el, onChange } = await mountTree()
    const input = document.createElement('input')
    row(el, 'f4').append(input)
    key(input, 'ArrowDown', { altKey: true })
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('own messages', () => {
  it('options.messages replace the texts', async () => {
    const { el } = await mountTree({ messages: { moved: (name, parent, place, total) => `${name} -> ${parent ?? 'top'} ${place}/${total}` } })
    key(handle(el, 'f4'), 'ArrowDown')
    await nextTick()
    expect(live(el)).toBe('Press -> top 3/3')
  })
})
