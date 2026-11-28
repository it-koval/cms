// @vitest-environment jsdom
// SPEC 13.3 I15, 13.6 У1: the tree of pages. The handle moves a node with a mouse or a finger (zones before / inside / after), Alt + arrows move it from the keyboard,
// a phone has «Переместить» (two touches), the home page cannot be passed, and every move reaches the parent as ONE event whose payload (treeOps.payload) is the list the server gets.
// jsdom has no layout: rows are 40 px apart in display order (height 36).
import { h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'
import * as T from './treeOps.js'
import SortableTree from './SortableTree.vue'

let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.classList.contains('st-row')) {
      const i = [...document.querySelectorAll('.st-row')].indexOf(this)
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

const tree = () => [
  { id: 'home', title: 'Главная', children: [] },
  { id: 'a', title: 'A', children: [] },
  { id: 'b', title: 'B', children: [{ id: 'b1', title: 'B1', children: [] }] },
  { id: 'c', title: 'C', children: [] },
]
async function mount() {
  const moves = []
  const invalid = []
  const nodes = tree()
  mounted = await mountWithPrimeVue({
    render: () => h(SortableTree, { nodes, label: (n) => n.title, canDrop: ({ node, parent, index }) => node.id === 'home' || !!parent || index > 0 || 'Главная всегда первая', locked: (n) => n.id === 'home', onMove: (e) => moves.push(e), onInvalid: (r) => invalid.push(r) }),
  }, { overlays: true })
  await settle()
  return { moves, invalid, root: mounted.root, nodes }
}
const grip = (root, id) => root.querySelector(`.st-item[data-id="${id}"] [data-sort-handle]`)
function ptr(target, type, { y = 0, pointerType = 'mouse' } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 10, clientY: y, button: 0 })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: 1 })
  target.dispatchEvent(ev)
}
async function drag(root, id, toY, pointerType) {
  const el = grip(root, id)
  ptr(el, 'pointerdown', { y: 5, pointerType })
  ptr(window, 'pointermove', { y: toY, pointerType })
  await settle()
  ptr(window, 'pointerup', { y: toY, pointerType })
  await settle()
}
const payloadOf = (e) => T.payload(e.nodes, e.groups).map((p) => `${p.id}@${p.parentId ?? '-'}:${p.position}`)
// display order: home 0, a 1, b 2, b1 3, c 4; the top quarter of a row is «before», the middle «inside», the bottom quarter «after»
const BEFORE = (row) => row * 40 + 2
const INSIDE = (row) => row * 40 + 18
const AFTER = (row) => row * 40 + 34

describe.each(['mouse', 'touch'])('%s drag by the handle', (pointerType) => {
  it('before a row: the node takes its place and the payload lists the whole top level', async () => {
    const { moves, root } = await mount()
    await drag(root, 'c', BEFORE(1), pointerType)
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ id: 'c', parentId: null, index: 1, from: { parentId: null, index: 3 }, to: { parentId: null, index: 1 } })
    expect(payloadOf(moves[0])).toEqual(['home@-:0', 'c@-:1', 'a@-:2', 'b@-:3'])
  })

  it('inside a row: the node becomes its last child', async () => {
    const { moves, root } = await mount()
    await drag(root, 'a', INSIDE(2), pointerType)
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ id: 'a', parentId: 'b', index: 1 })
    // both groups that changed are sent: the old parent (top level) and the new one
    expect(payloadOf(moves[0])).toContain('home@-:0')
    expect(T.payload(moves[0].nodes, moves[0].groups).filter((p) => p.parentId === 'b').map((p) => p.id)).toEqual(['b1', 'a'])
  })

  it('after a row: the node goes below it', async () => {
    const { moves, root } = await mount()
    await drag(root, 'a', AFTER(4), pointerType)
    expect(moves[0]).toMatchObject({ id: 'a', parentId: null, index: 3 })
    expect(payloadOf(moves[0])).toEqual(['home@-:0', 'b@-:1', 'c@-:2', 'a@-:3'])
  })

  it('a drop before the home page is refused with a reason and nothing moves', async () => {
    const { moves, invalid, root } = await mount()
    await drag(root, 'c', BEFORE(0), pointerType)
    expect(moves).toHaveLength(0)
    expect(invalid).toEqual([t('ui.tree_home_first')])
  })

  it('a drop on the place where the node already stands sends nothing', async () => {
    const { moves, invalid, root } = await mount()
    await drag(root, 'a', AFTER(1), pointerType)
    expect(moves).toHaveLength(0)
    expect(invalid).toHaveLength(0)
  })
})

describe('the bottom quarter of a branch (as before the move to PrimeVue: aim() of release/0.4.0)', () => {
  async function hold(root, id, toY) {
    ptr(grip(root, id), 'pointerdown', { y: 5 })
    ptr(window, 'pointermove', { y: toY })
    await settle()
  }
  async function release(toY) {
    ptr(window, 'pointerup', { y: toY })
    await settle()
  }
  const childrenOf = (e, parentId) => T.payload(e.nodes, e.groups).filter((p) => p.parentId === parentId).map((p) => p.id)

  it('an open branch: the brother above dropped on its bottom quarter becomes its FIRST child', async () => {
    const { moves, invalid, root } = await mount()
    await hold(root, 'a', AFTER(2))
    const b = root.querySelector('.st-item[data-id="b"] .st-row')
    expect(b.classList.contains('d-after')).toBe(true)
    expect(b.classList.contains('d-bad')).toBe(false)
    await release(AFTER(2))
    expect(invalid).toHaveLength(0)
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ id: 'a', parentId: 'b', index: 0, from: { parentId: null, index: 1 }, to: { parentId: 'b', index: 0 } })
    expect(childrenOf(moves[0], 'b')).toEqual(['a', 'b1'])
  })

  it('an open branch: the brother below dropped on its bottom quarter becomes its FIRST child (the plain «after» is its own place)', async () => {
    const { moves, invalid, root } = await mount()
    await hold(root, 'c', AFTER(2))
    const b = root.querySelector('.st-item[data-id="b"] .st-row')
    expect(b.classList.contains('d-after')).toBe(true)
    expect(b.classList.contains('d-bad')).toBe(false)
    expect(root.querySelector('.st-why')).toBeNull()
    await release(AFTER(2))
    expect(invalid).toHaveLength(0)
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ id: 'c', parentId: 'b', index: 0, from: { parentId: null, index: 3 }, to: { parentId: 'b', index: 0 } })
    expect(childrenOf(moves[0], 'b')).toEqual(['c', 'b1'])
    expect(payloadOf(moves[0])).toEqual(expect.arrayContaining(['home@-:0', 'a@-:1', 'b@-:2']))
  })

  it('an open branch: its own first child dropped there stays (nothing is sent)', async () => {
    const { moves, invalid, root } = await mount()
    await hold(root, 'b1', AFTER(2))
    await release(AFTER(2))
    expect(moves).toHaveLength(0)
    expect(invalid).toHaveLength(0)
  })

  it('a folded branch: the bottom quarter is the place after it, at its own level', async () => {
    const { moves, root } = await mount()
    root.querySelector('.st-item[data-id="b"] .st-twist').click()
    await settle()
    expect(root.querySelector('.st-item[data-id="b1"]')).toBeNull() // rows now: home 0, a 1, b 2, c 3
    await hold(root, 'a', AFTER(2))
    await release(AFTER(2))
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ id: 'a', parentId: null, index: 2 })
    expect(payloadOf(moves[0])).toEqual(['home@-:0', 'b@-:1', 'a@-:2', 'c@-:3'])
  })

  it('a folded branch: the brother below dropped on its bottom quarter is already there (nothing is sent)', async () => {
    const { moves, invalid, root } = await mount()
    root.querySelector('.st-item[data-id="b"] .st-twist').click()
    await settle()
    await hold(root, 'c', AFTER(2))
    await release(AFTER(2))
    expect(moves).toHaveLength(0)
    expect(invalid).toHaveLength(0)
  })

  it('the keyboard next to an open branch is the same as before: Alt + ↑ on the brother below puts it before the branch, not inside', async () => {
    const { moves, root } = await mount()
    const el = grip(root, 'c')
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true }))
    await settle()
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ id: 'c', parentId: null, index: 2 })
    expect(payloadOf(moves[0])).toEqual(['home@-:0', 'a@-:1', 'c@-:2', 'b@-:3'])
  })
})

describe('keyboard', () => {
  async function alt(root, id, key) {
    const el = grip(root, id)
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true }))
    await settle()
  }
  it('Alt + ↓ moves one place down, Alt + → nests into the brother above, Alt + ← takes it out', async () => {
    const { moves, root } = await mount()
    await alt(root, 'a', 'ArrowDown')
    expect(moves[0]).toMatchObject({ id: 'a', parentId: null, index: 2 })
    expect(payloadOf(moves[0])).toEqual(['home@-:0', 'b@-:1', 'a@-:2', 'c@-:3'])
    await alt(root, 'c', 'ArrowRight')
    expect(moves[1]).toMatchObject({ id: 'c', parentId: 'b', index: 1 })
    await alt(root, 'b1', 'ArrowLeft')
    expect(moves[2]).toMatchObject({ id: 'b1', parentId: null, index: 3 })
  })

  it('a plain arrow (no Alt) moves nothing', async () => {
    const { moves, root } = await mount()
    const el = grip(root, 'a')
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    await settle()
    expect(moves).toHaveLength(0)
  })

  it('the home page has a lock, not a handle, and Alt + ↑ before it is refused by the rule of the screen', async () => {
    const { moves, invalid, root } = await mount()
    expect(grip(root, 'home')).toBeNull()
    expect(root.querySelector('.st-item[data-id="home"] .st-fixed')).not.toBeNull()
    await alt(root, 'a', 'ArrowUp')
    expect(moves).toHaveLength(0)
    expect(invalid).toEqual(['Главная всегда первая'])
  })
})

describe('a phone: «Переместить» in two touches', () => {
  it('the row button opens the menu of four steps, the second touch moves the node', async () => {
    vp.phone = true
    const { moves, root } = await mount()
    expect(root.querySelector('.st-tools')).toBeNull()
    root.querySelector('.st-item[data-id="a"] .st-mv').click()
    await settle()
    const items = [...document.querySelectorAll('.p-menu-item-link')]
    expect(items.map((i) => i.textContent.trim())).toEqual(expect.arrayContaining([t('ui.tree_down')]))
    items.find((i) => i.textContent.includes(t('ui.tree_down'))).click()
    await settle()
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ id: 'a', parentId: null, index: 2 })
  })

  it('the home page has no «Переместить»', async () => {
    vp.phone = true
    const { root } = await mount()
    expect(root.querySelector('.st-item[data-id="home"] .st-mv')).toBeNull()
  })
})

describe('autoscroll', () => {
  it('a drag near the bottom edge of the scrolling box scrolls it', async () => {
    const { root } = await mount()
    const box = document.createElement('div')
    box.style.overflowY = 'auto'
    Object.defineProperty(box, 'scrollHeight', { value: 1000 })
    Object.defineProperty(box, 'clientHeight', { value: 200 })
    const rect = { left: 0, right: 300, top: 0, bottom: 200, width: 300, height: 200, x: 0, y: 0 }
    const stub = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () { return this === box ? rect : stub.call(this) }
    const wrap = root.querySelector('.st-wrap')
    box.appendChild(wrap)
    root.appendChild(box)
    const el = grip(box, 'a')
    ptr(el, 'pointerdown', { y: 50 })
    ptr(window, 'pointermove', { y: 195 })
    expect(box.scrollTop).toBeGreaterThan(0)
    ptr(window, 'pointerup', { y: 195 })
    await settle()
  })
})

describe('focus after a keyboard move (D6)', () => {
  it('Alt + ↓ on a tree that the parent disables while it saves: the focus is back on the row of the moved page when it is enabled again', async () => {
    const nodes = ref(tree())
    const busy = ref(false)
    mounted = await mountWithPrimeVue({
      render: () => h(SortableTree, {
        nodes: nodes.value, disabled: busy.value, label: (n) => n.title, locked: (n) => n.id === 'home',
        onMove: async (e) => {
          busy.value = true
          await nextTick()
          nodes.value = e.nodes // the page list comes back from the server
          await new Promise((r) => setTimeout(r, 20))
          busy.value = false
        },
      }),
    }, { overlays: true })
    await settle()
    const el = grip(mounted.root, 'a')
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true, cancelable: true }))
    await settle()
    await new Promise((r) => setTimeout(r, 60))
    await settle()
    const ids = [...mounted.root.querySelectorAll('.st-item')].map((li) => li.getAttribute('data-id'))
    expect(ids.indexOf('a')).toBeGreaterThan(ids.indexOf('b')) // it moved
    const active = document.activeElement
    expect(active.closest('.st-item')?.getAttribute('data-id')).toBe('a') // on the row of the moved page (the button of the pressed direction, or its handle), not on body
    expect(active.disabled).toBe(false)
  })
})
