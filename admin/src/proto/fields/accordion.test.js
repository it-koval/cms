// @vitest-environment jsdom
// П4 / У4: Accordion as a repeater: keyboard between headers, lazy, actions outside the header, readonly (all open), reorder, nested.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { h, nextTick, reactive } from 'vue'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import RepeaterDemo from './RepeaterDemo.vue'
import { installMatchMedia } from './setup.js'

beforeAll(() => installMatchMedia())
let mounted
afterEach(() => { mounted?.unmount(); mounted = null; document.body.innerHTML = '' })

const key = (target, code) => {
  const ev = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })
  target.dispatchEvent(ev)
  return ev
}
const headers = (el) => [...el.querySelectorAll('[data-pc-name="accordionheader"]')]

async function repeater({ readonly = false, open = null, n = 3 } = {}) {
  const state = reactive({
    items: Array.from({ length: n }, (_, i) => ({ _id: `i${i + 1}`, title: `Item ${i + 1}` })),
    open,
    log: [],
  })
  mounted = await mountProto({
    render: () => h(RepeaterDemo, {
      items: state.items, modelValue: state.open, readonly,
      'onUpdate:modelValue': (v) => { state.log.push(v); state.open = v },
      onRemove: (id) => { state.items = state.items.filter((x) => x._id !== id) },
      onReorder: (next) => { state.items = next },
      onAdd: () => { state.items = [...state.items, { _id: `i${state.items.length + 1}x`, title: 'New' }] },
    }),
  })
  document.body.appendChild(mounted.el)
  await flushPromises()
  return { state, el: mounted.el }
}

describe('keyboard', () => {
  it('ArrowDown / ArrowUp / Home / End move focus between HEADERS only (never onto the action buttons), with wrap-around', async () => {
    const { el } = await repeater()
    const hs = headers(el)
    expect(hs.length).toBe(3)
    hs[0].focus()
    key(hs[0], 'ArrowDown'); expect(document.activeElement).toBe(hs[1])
    key(hs[1], 'ArrowDown'); expect(document.activeElement).toBe(hs[2])
    key(hs[2], 'ArrowDown'); expect(document.activeElement).toBe(hs[0]) // wraps
    key(hs[0], 'ArrowUp'); expect(document.activeElement).toBe(hs[2])
    key(hs[2], 'Home'); expect(document.activeElement).toBe(hs[0])
    key(hs[0], 'End'); expect(document.activeElement).toBe(hs[2])
  })

  it('arrow keys are default-prevented on a header (page does not scroll)', async () => {
    const { el } = await repeater()
    expect(key(headers(el)[0], 'ArrowDown').defaultPrevented).toBe(true)
  })

  it('Enter and Space on a header toggle it; Enter on an action button does NOT toggle', async () => {
    const { el, state } = await repeater()
    const hs = headers(el)
    key(hs[0], 'Enter'); await flushPromises()
    expect(state.open).toBe('i1')
    key(hs[0], 'Space'); await flushPromises()
    expect(state.open).toBeNull()
    const rm = el.querySelector('[aria-label="Remove Item 1"]')
    key(rm, 'Enter'); await flushPromises()
    expect(state.open).toBeNull()
  })

  it('arrow keys on an action button do nothing to focus (they are not header keys)', async () => {
    const { el } = await repeater()
    const rm = el.querySelector('[aria-label="Remove Item 1"]')
    rm.focus()
    key(rm, 'ArrowDown')
    expect(document.activeElement).toBe(rm)
  })

  it('Tab order inside a row is the grip, the header, then Remove (a native <button> each)', async () => {
    const { el } = await repeater()
    const row = el.querySelector('[data-rep-row="i1"]')
    const stops = [...row.querySelectorAll('button')]
    expect(stops.map((b) => b.getAttribute('aria-label') || b.getAttribute('data-pc-name'))).toEqual(['Reorder Item 1', 'accordionheader', 'Remove Item 1'])
    expect(stops.every((b) => b.tabIndex === 0 || b.disabled)).toBe(true)
  })
})

describe('single open item, lazy content', () => {
  it('lazy: no content in the DOM until opened; opening a second item collapses the first (content leaves after the collapse transition)', async () => {
    const { el, state } = await repeater()
    expect(el.querySelectorAll('input[id^=rep_]').length).toBe(0)
    headers(el)[0].click(); await flushPromises()
    expect(state.open).toBe('i1')
    expect(el.querySelectorAll('input[id^=rep_]').length).toBe(1)
    headers(el)[1].click(); await flushPromises()
    expect(state.open).toBe('i2')
    expect(headers(el).map((x) => x.getAttribute('aria-expanded'))).toEqual(['false', 'true', 'false'])
    expect(el.querySelectorAll('input[id^=rep_]').length).toBeGreaterThanOrEqual(1) // i1 content may still be there until the leave transition ends (no transitionend in jsdom)
    expect(el.querySelector('#rep_i2_t')).toBeTruthy()
  })

  it('clicking the open header closes it and emits null (the map entry becomes null)', async () => {
    const { el, state } = await repeater({ open: 'i2' })
    expect(headers(el)[1].getAttribute('aria-expanded')).toBe('true')
    headers(el)[1].click(); await flushPromises()
    expect(state.log.at(-1)).toBeNull()
    expect(headers(el)[1].getAttribute('aria-expanded')).toBe('false')
  })

  it('the parent can open an item programmatically (canvas opens an item by path)', async () => {
    const { el, state } = await repeater()
    state.open = 'i3'
    await flushPromises()
    expect(headers(el)[2].getAttribute('aria-expanded')).toBe('true')
    expect(el.querySelector('#rep_i3_t')).toBeTruthy()
  })

  it('a/11y: header has aria-expanded and aria-controls; the content region is labelled by the header', async () => {
    const { el } = await repeater({ open: 'i1' })
    const hd = headers(el)[0]
    const content = document.getElementById(hd.getAttribute('aria-controls'))
    expect(content).toBeTruthy()
    expect(content.getAttribute('role')).toBe('region')
    expect(content.getAttribute('aria-labelledby')).toBe(hd.id)
  })

  it('caveat: with lazy a COLLAPSED header points aria-controls at an id that is not in the DOM', async () => {
    const { el } = await repeater()
    const hd = headers(el)[1]
    expect(hd.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(hd.getAttribute('aria-controls'))).toBeNull()
  })

  it('data-focus-target: after "Add" and opening the new item the first control of its content is findable on the next tick', async () => {
    const { el, state } = await repeater({ n: 1 })
    ;[...el.querySelectorAll('button')].find((b) => b.textContent.includes('Add item')).click()
    await nextTick()
    const added = state.items.at(-1)._id
    state.open = added
    await flushPromises()
    const target = el.querySelector(`[data-rep-row="${added}"]`).closest('[data-pc-name="accordionpanel"]').querySelector('[data-focus-target]')
    expect(target).toBeTruthy()
    target.focus()
    expect(document.activeElement).toBe(target)
  })

  it('remove: the removed item vanishes, the open item stays open', async () => {
    const { el, state } = await repeater({ open: 'i3' })
    el.querySelector('[aria-label="Remove Item 1"]').click(); await flushPromises()
    expect(headers(el).map((x) => x.textContent.trim())).toEqual(['Item 2', 'Item 3'])
    expect(headers(el)[1].getAttribute('aria-expanded')).toBe('true')
    expect(state.open).toBe('i3')
  })

  it('reorder keeps the open item open and keyboard navigation follows the new DOM order', async () => {
    const { el } = await repeater({ open: 'i1' })
    const grip = el.querySelector('[aria-label="Reorder Item 1"]')
    grip.focus(); key(grip, 'ArrowDown'); await flushPromises()
    expect(headers(el).map((x) => x.textContent.trim())).toEqual(['Item 2', 'Item 1', 'Item 3'])
    expect(headers(el)[1].getAttribute('aria-expanded')).toBe('true')
    headers(el)[0].focus()
    key(headers(el)[0], 'ArrowDown')
    expect(document.activeElement.textContent.trim()).toBe('Item 1')
  })

  it('lazy content is re-created on every open: typed state lives only in the model (the item), not in the field', async () => {
    const { el, state } = await repeater({ open: 'i1' })
    const input = el.querySelector('#rep_i1_t')
    input.value = 'Renamed'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
    expect(state.items[0].title).toBe('Renamed')
    headers(el)[1].click(); await flushPromises()
    headers(el)[0].click(); await flushPromises()
    expect(el.querySelector('#rep_i1_t').value).toBe('Renamed')
  })
})

describe('readonly: every item open, header clicks cannot close', () => {
  it('all panels open with aria-expanded=true', async () => {
    const { el } = await repeater({ readonly: true })
    expect(headers(el).map((x) => x.getAttribute('aria-expanded'))).toEqual(['true', 'true', 'true'])
    expect(el.querySelectorAll('input[id^=rep_]').length).toBe(3)
  })

  it('FINDING: a click on a header still collapses the panel inside Accordion (it mutates its own d_value) ... unless the parent hands back a NEW array', async () => {
    const { el } = await repeater({ readonly: true })
    headers(el)[0].click(); await flushPromises()
    // RepeaterDemo answers every event with a fresh copy of all ids, so the watcher on `value` restores d_value
    expect(headers(el).map((x) => x.getAttribute('aria-expanded'))).toEqual(['true', 'true', 'true'])
    key(headers(el)[1], 'Enter'); await flushPromises()
    key(headers(el)[2], 'Space'); await flushPromises()
    expect(headers(el).map((x) => x.getAttribute('aria-expanded'))).toEqual(['true', 'true', 'true'])
  })

  it('without the fresh-array answer the panel really closes (shows why the workaround is needed)', async () => {
    const { default: Accordion } = await import('primevue/accordion')
    const { default: AccordionPanel } = await import('primevue/accordionpanel')
    const { default: AccordionHeader } = await import('primevue/accordionheader')
    const { default: AccordionContent } = await import('primevue/accordioncontent')
    const ids = ['a', 'b']
    mounted = await mountProto({
      render: () => h(Accordion, { value: ids, multiple: true, lazy: true }, { default: () => ids.map((v) => h(AccordionPanel, { value: v, key: v }, { default: () => [h(AccordionHeader, null, { default: () => v }), h(AccordionContent, null, { default: () => 'body ' + v })] })) }),
    })
    await flushPromises()
    const hs = headers(mounted.el)
    hs[0].click(); await flushPromises()
    expect(hs[0].getAttribute('aria-expanded')).toBe('false')
  })
})

describe('nested repeater (a repeater inside an item)', () => {
  it('ArrowDown in the inner Accordion stays inside it', async () => {
    const inner = reactive({ items: [{ _id: 'n1', title: 'Inner 1' }, { _id: 'n2', title: 'Inner 2' }], open: null })
    const outer = reactive({ items: [{ _id: 'o1', title: 'Outer 1' }, { _id: 'o2', title: 'Outer 2' }], open: 'o1' })
    mounted = await mountProto({
      render: () => h(RepeaterDemo, { items: outer.items, modelValue: outer.open, 'onUpdate:modelValue': (v) => { outer.open = v } }, {
        inner: ({ item }) => (item._id === 'o1' ? h(RepeaterDemo, { items: inner.items, modelValue: inner.open, 'onUpdate:modelValue': (v) => { inner.open = v } }) : null),
      }),
    })
    document.body.appendChild(mounted.el)
    await flushPromises()
    const innerHeaders = [...mounted.el.querySelectorAll('[data-pc-name="accordioncontent"] [data-pc-name="accordionheader"]')]
    expect(innerHeaders.map((x) => x.textContent.trim())).toEqual(['Inner 1', 'Inner 2'])
    innerHeaders[0].focus()
    key(innerHeaders[0], 'ArrowDown')
    expect(document.activeElement).toBe(innerHeaders[1])
    key(innerHeaders[1], 'ArrowDown')
    expect(document.activeElement).toBe(innerHeaders[0]) // wraps inside the inner list, does not jump to "Outer 2"
    key(innerHeaders[0], 'End')
    expect(document.activeElement).toBe(innerHeaders[1])
  })
})
