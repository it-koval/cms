// @vitest-environment jsdom
// Review P2 (П2 and И15): a sortable list inside a registered layer (editor sidebar И20, repeater or photos in a Dialog/Drawer).
// Rule: one Escape does ONE thing. During a drag or an undoable keyboard move it undoes the move and the layer stays open; the next Escape closes the layer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import SortList from '../sortable/SortList.vue'
import { makeLower, appWith } from './fixtures.js'
import { mountRender, pressEscape, resetAll, settle } from './harness.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () { // vertical rows 40px apart, as in sortable.test.js
    if (this.hasAttribute('data-sort-item')) {
      const i = [...this.parentElement.children].filter((c) => c.hasAttribute('data-sort-item')).indexOf(this)
      return { left: 0, right: 300, top: i * 40, bottom: i * 40 + 36, width: 300, height: 36, x: 0, y: i * 40 }
    }
    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
  }
})
afterEach(async () => { HTMLElement.prototype.getBoundingClientRect = origRect; await settle(); mounted?.unmount(); mounted = null; resetAll() })

const sections = ['a', 'b', 'c', 'd'].map((id) => ({ id, title: `Sec ${id}` }))
const order = () => [...document.querySelectorAll('.p-drawer [data-sort-item]')].map((n) => n.dataset.id)
const handle = (id) => document.querySelector(`.p-drawer [data-id="${id}"] [data-sort-handle]`)
function ptr(target, type, { x = 0, y = 0 } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
  Object.defineProperty(ev, 'pointerId', { value: 1 })
  target.dispatchEvent(ev)
}
const keyOn = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true }))

async function openDrawer() {
  const state = { open: ref(false) }
  const closed = vi.fn()
  const Lower = makeLower('drawer', state, { onClose: closed, content: () => [h(SortList, { initial: sections })] })
  mounted = await mountRender(appWith(() => [h('button', { id: 'opener' }, 'Open'), h(Lower)]))
  state.open.value = true
  await settle()
  return { state, closed }
}

describe('a sortable list inside a Drawer registered with useLayer', () => {
  it('control: Escape with nothing to undo closes the Drawer', async () => {
    const { state, closed } = await openDrawer()
    expect(order()).toEqual(['a', 'b', 'c', 'd'])
    pressEscape(handle('a'))
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })

  it('Escape during a pointer drag restores the order and the Drawer stays open; the next Escape closes it', async () => {
    const { state, closed } = await openDrawer()
    ptr(handle('a'), 'pointerdown', { x: 10, y: 10 })
    ptr(window, 'pointermove', { x: 50, y: 90 }) // over row c
    await settle()
    expect(order()).toEqual(['b', 'c', 'a', 'd'])
    const first = pressEscape(handle('a'))
    await settle()
    expect(first.defaultPrevented).toBe(true)
    expect(order()).toEqual(['a', 'b', 'c', 'd'])
    expect(closed).not.toHaveBeenCalled()
    expect(state.open.value).toBe(true)
    expect(document.querySelector('.p-drawer')).not.toBeNull()
    ptr(window, 'pointerup', { x: 50, y: 90 }) // the release after the cancel commits nothing
    await settle()
    expect(order()).toEqual(['a', 'b', 'c', 'd'])
    pressEscape(handle('a'))
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })

  it('Escape on the handle after keyboard moves undoes them (the coordinator no longer swallows the key) and the Drawer stays open', async () => {
    const { state, closed } = await openDrawer()
    handle('a').focus()
    keyOn(handle('a'), 'ArrowDown')
    keyOn(handle('a'), 'ArrowDown')
    await settle()
    expect(order()).toEqual(['b', 'c', 'a', 'd'])
    const esc = pressEscape(handle('a'))
    await settle()
    expect(esc.defaultPrevented).toBe(true)
    expect(order()).toEqual(['a', 'b', 'c', 'd'])
    expect(closed).not.toHaveBeenCalled()
    expect(state.open.value).toBe(true)
    pressEscape(handle('a')) // nothing left to undo: now the layer closes
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('after the focus left the handle the moves can no longer be undone: Escape closes the Drawer', async () => {
    const { state, closed } = await openDrawer()
    handle('a').focus()
    keyOn(handle('a'), 'ArrowDown')
    handle('a').blur()
    await settle()
    pressEscape(document.body)
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })
})
