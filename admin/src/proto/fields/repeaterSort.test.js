// @vitest-environment jsdom
// Review P2 (П4 / У4 and И15): the Accordion repeater with the useSortableList HANDLE instead of Up/Down buttons (SPEC 13.3 removes the buttons).
// What is checked: arrows on the handle move the item and do not move focus along the headers; pointer drags (mouse and finger); Escape; the open item stays open; the grip does not toggle.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { h, nextTick, reactive } from 'vue'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import RepeaterDemo from './RepeaterDemo.vue'
import { installMatchMedia } from './setup.js'

beforeAll(() => installMatchMedia())
let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () { // header rows 40px apart in DOM order (an open panel is taller in a browser; the rows still do not overlap)
    if (this.hasAttribute('data-sort-item')) {
      const i = [...document.querySelectorAll('[data-sort-item]')].indexOf(this)
      return { left: 0, right: 300, top: i * 40, bottom: i * 40 + 36, width: 300, height: 36, x: 0, y: i * 40 }
    }
    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
  }
})
afterEach(() => { HTMLElement.prototype.getBoundingClientRect = origRect; mounted?.unmount(); mounted = null; document.body.innerHTML = '' })

const headers = (el) => [...el.querySelectorAll('[data-pc-name="accordionheader"]')]
const titles = (el) => headers(el).map((x) => x.textContent.trim())
const grip = (el, n) => el.querySelector(`[aria-label="Reorder Item ${n}"]`)
const key = (target, k) => { const ev = new KeyboardEvent('keydown', { code: k, key: k, bubbles: true, cancelable: true }); target.dispatchEvent(ev); return ev }
function ptr(target, type, { x = 0, y = 0, pointerType = 'mouse' } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: 1 })
  target.dispatchEvent(ev)
}

async function repeater({ open = null, n = 4 } = {}) {
  const state = reactive({ items: Array.from({ length: n }, (_, i) => ({ _id: `i${i + 1}`, title: `Item ${i + 1}` })), open, reorders: 0 })
  mounted = await mountProto({
    render: () => h(RepeaterDemo, {
      items: state.items, modelValue: state.open,
      'onUpdate:modelValue': (v) => { state.open = v },
      onReorder: (next) => { state.items = next; state.reorders++ },
    }),
  })
  document.body.appendChild(mounted.el)
  await flushPromises()
  return { state, el: mounted.el }
}

describe('arrows on the handle', () => {
  it('ArrowDown / ArrowUp on the grip move the item; the focus stays on that item\'s grip and does not walk along the headers', async () => {
    const { el } = await repeater({ open: 'i1' })
    const g = grip(el, 1)
    g.focus()
    const ev = key(g, 'ArrowDown')
    await flushPromises()
    expect(ev.defaultPrevented).toBe(true)
    expect(titles(el)).toEqual(['Item 2', 'Item 1', 'Item 3', 'Item 4'])
    expect(document.activeElement).toBe(grip(el, 1)) // keyed, so the very same element
    expect(document.activeElement.getAttribute('aria-label')).toBe('Reorder Item 1')
    key(grip(el, 1), 'ArrowUp'); await flushPromises()
    expect(titles(el)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4'])
  })

  it('the header\'s own arrows still walk along the headers, and do not move items', async () => {
    const { el, state } = await repeater()
    const hs = headers(el)
    hs[0].focus()
    key(hs[0], 'ArrowDown')
    expect(document.activeElement).toBe(hs[1])
    expect(state.reorders).toBe(0)
  })

  it('the handle is not inside the header: the key does not reach Accordion (no header gets focus, no toggle)', async () => {
    const { el, state } = await repeater()
    expect(grip(el, 2).closest('[data-pc-name="accordionheader"]')).toBeNull()
    grip(el, 2).focus()
    key(grip(el, 2), 'ArrowDown'); await flushPromises()
    expect(headers(el).includes(document.activeElement)).toBe(false)
    expect(state.open).toBeNull()
  })

  it('Home / End send the item to the ends; the open item stays open and the order of headers is the new order', async () => {
    const { el, state } = await repeater({ open: 'i2' })
    grip(el, 2).focus()
    key(grip(el, 2), 'End'); await flushPromises()
    expect(titles(el)).toEqual(['Item 1', 'Item 3', 'Item 4', 'Item 2'])
    expect(headers(el)[3].getAttribute('aria-expanded')).toBe('true')
    expect(state.open).toBe('i2')
  })

  it('a click on the grip does not toggle the panel', async () => {
    const { el, state } = await repeater()
    grip(el, 1).click(); await flushPromises()
    expect(state.open).toBeNull()
    expect(headers(el)[0].getAttribute('aria-expanded')).toBe('false')
  })

  it('the move is announced in the live line', async () => {
    const { el } = await repeater()
    grip(el, 1).focus()
    key(grip(el, 1), 'ArrowDown'); await flushPromises()
    expect(el.querySelector('[data-testid="rep-live"]').textContent).toBe('Item 1 moved to position 2 of 4')
  })

  it('Escape on the grip undoes the keyboard moves', async () => {
    const { el } = await repeater()
    grip(el, 1).focus()
    key(grip(el, 1), 'ArrowDown'); await flushPromises(); key(grip(el, 1), 'ArrowDown'); await flushPromises() // the parent hands the new array back between presses
    expect(titles(el)).toEqual(['Item 2', 'Item 3', 'Item 1', 'Item 4'])
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
    grip(el, 1).dispatchEvent(esc); await flushPromises()
    expect(esc.defaultPrevented).toBe(true)
    expect(titles(el)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4'])
  })
})

describe.each([['mouse'], ['touch']])('pointer drag by the grip, pointerType %s', (pointerType) => {
  it('moves the first item below the third; commits once on release; the open item stays open', async () => {
    const { el, state } = await repeater({ open: 'i4' })
    ptr(grip(el, 1), 'pointerdown', { x: 10, y: 10, pointerType })
    await nextTick()
    ptr(window, 'pointermove', { x: 50, y: 90, pointerType }) // inside the third header row
    await flushPromises()
    expect(titles(el)).toEqual(['Item 2', 'Item 3', 'Item 1', 'Item 4']) // live preview
    expect(state.reorders).toBe(0)
    ptr(window, 'pointerup', { x: 50, y: 90, pointerType })
    await flushPromises()
    expect(state.reorders).toBe(1)
    expect(state.items.map((x) => x.title)).toEqual(['Item 2', 'Item 3', 'Item 1', 'Item 4'])
    expect(headers(el)[3].getAttribute('aria-expanded')).toBe('true')
    expect(state.open).toBe('i4')
  })

  it('pointerdown on the grip does not toggle the panel and Escape during the drag restores the order', async () => {
    const { el, state } = await repeater()
    ptr(grip(el, 1), 'pointerdown', { x: 10, y: 10, pointerType })
    ptr(window, 'pointermove', { x: 50, y: 90, pointerType })
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(titles(el)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4'])
    expect(state.reorders).toBe(0)
    expect(state.open).toBeNull()
  })
})

describe('markup', () => {
  it('the grip is a native <button> with a PrimeIcons icon, touch-action none and a 44px hit area (CSS), no HTML5 draggable', async () => {
    const { el } = await repeater()
    const g = grip(el, 1)
    expect(g.tagName).toBe('BUTTON')
    expect(g.querySelector('i.pi.pi-bars')).toBeTruthy()
    expect(g.style.touchAction).toBe('none')
    expect(el.querySelector('[draggable="true"]')).toBeNull()
    expect(el.querySelectorAll('[aria-label^="Up "], [aria-label^="Down "]')).toHaveLength(0)
  })
})
