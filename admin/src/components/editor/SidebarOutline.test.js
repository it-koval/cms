// @vitest-environment jsdom
// SPEC 13.3 I15: the handle of a row in «Структура» (useSortableList): mouse, finger, the keyboard (arrows, Home, End) and Escape give the order the user asked for.
// The real SidebarOutline and the real useSortableList are mounted; the editor is a reactive stand-in whose reorderSec does what editorState.reorder does.
import { h, provide, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import SidebarOutline from './SidebarOutline.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

vi.mock('@/schema/sections.js', () => ({ getSectionType: () => null, sectionName: (type) => type, NO_H1_NOTICE: '' }))

let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.classList.contains('ol-row') && this.dataset.id && !this.classList.contains('ol-fixed')) {
      const i = [...this.parentElement.querySelectorAll(':scope > .ol-row[data-id]')].indexOf(this)
      const top = i * 40
      return { left: 0, right: 300, top, bottom: top + 36, width: 300, height: 36, x: 0, y: top }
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

const ids = (ed) => ed.sections.map((s) => s.id).join('')
async function mount(order = 'ABCD') {
  const ed = reactive({
    sections: [...order].map((id) => ({ id, type: `t${id}`, hidden: false })), readOnly: false, hasH1: true, canAdd: true, hasFields: false, listing: null, sb: 'outline', sel: null,
    template: null, tplInfo: { chg: false, err: false }, info: new Proxy({}, { get: () => ({ chg: false, err: false, isNew: false, keys: [] }) }),
  })
  const ui = {
    reorderSec: vi.fn((from, to) => {
      const a = ed.sections
      const f = a.findIndex((s) => s.id === from)
      const k = a.findIndex((s) => s.id === to)
      if (f < 0 || k < 0 || f === k) return
      const [it] = a.splice(f, 1)
      a.splice(k, 0, it)
    }),
    openForm: vi.fn(), openTpl: vi.fn(), addAt: vi.fn(), showListing: vi.fn(),
  }
  const Host = { setup() { provide(EDITOR_KEY, ed); provide(EDITOR_UI_KEY, ui); return () => h(SidebarOutline) } }
  mounted = await mountWithPrimeVue(Host)
  await settle()
  return { ed, ui, root: mounted.root }
}
const handle = (root, id) => root.querySelector(`.ol-row[data-id="${id}"] [data-sort-handle]`)
function ptr(target, type, { y = 0, pointerType = 'mouse' } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 10, clientY: y, button: 0 })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: 1 })
  target.dispatchEvent(ev)
}
async function key(el, k) {
  el.focus()
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
  await settle()
}
async function drag(root, id, toY, pointerType) {
  const el = handle(root, id)
  ptr(el, 'pointerdown', { y: 5, pointerType })
  ptr(window, 'pointermove', { y: toY, pointerType })
  await settle()
  ptr(window, 'pointerup', { y: toY, pointerType })
  await settle()
}

describe('the handle of a row of «Структура»', () => {
  for (const pointerType of ['mouse', 'touch']) {
    it(`${pointerType}: the first section dragged to the end goes to the end and the others keep their order`, async () => {
      const { ed, ui, root } = await mount()
      await drag(root, 'A', 4 * 40 - 10, pointerType)
      expect(ids(ed)).toBe('BCDA')
      expect(ui.reorderSec).toHaveBeenCalledTimes(1)
    })
    it(`${pointerType}: the last section dragged to the start goes to the start`, async () => {
      const { ed, root } = await mount()
      await drag(root, 'D', 5, pointerType)
      expect(ids(ed)).toBe('DABC')
    })
  }

  it('mouse: dragged down by three places (a middle section) lands there', async () => {
    const { ed, root } = await mount('ABCDE')
    await drag(root, 'B', 4 * 40 + 5, 'mouse')
    expect(ids(ed)).toBe('ACDEB')
  })

  it('a neighbour swap by one place is unchanged: ArrowDown then ArrowUp', async () => {
    const { ed, root } = await mount()
    await key(handle(root, 'B'), 'ArrowDown')
    expect(ids(ed)).toBe('ACBD')
    await key(handle(root, 'B'), 'ArrowUp')
    expect(ids(ed)).toBe('ABCD')
  })

  it('End and Home go to the ends', async () => {
    const { ed, root } = await mount()
    await key(handle(root, 'A'), 'End')
    expect(ids(ed)).toBe('BCDA')
    await key(handle(root, 'A'), 'Home')
    expect(ids(ed)).toBe('ABCD')
  })

  it('Escape after two ArrowUp returns the original order', async () => {
    const { ed, root } = await mount()
    const c = handle(root, 'C')
    await key(c, 'ArrowUp')
    await key(handle(root, 'C'), 'ArrowUp')
    expect(ids(ed)).toBe('CABD')
    handle(root, 'C').focus()
    pressEscape(handle(root, 'C'))
    await settle()
    expect(ids(ed)).toBe('ABCD')
  })

  it('Escape after two ArrowDown returns the original order', async () => {
    const { ed, root } = await mount()
    await key(handle(root, 'A'), 'ArrowDown')
    await key(handle(root, 'A'), 'ArrowDown')
    expect(ids(ed)).toBe('BCAD')
    handle(root, 'A').focus()
    pressEscape(handle(root, 'A'))
    await settle()
    expect(ids(ed)).toBe('ABCD')
  })

  it('a read-only page has no handles', async () => {
    const { root } = await (async () => {
      const r = await mount()
      r.ed.readOnly = true
      await settle()
      return r
    })()
    expect(root.querySelectorAll('[data-sort-handle]')).toHaveLength(0)
  })
})
