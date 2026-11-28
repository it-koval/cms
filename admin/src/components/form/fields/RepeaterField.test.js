// @vitest-environment jsdom
// RepeaterField on Accordion (SPEC 4.5.2 №18, 13.6 У4): one item open, the handle and the buttons beside the header, no lazy, a read-only form shows a plain list.
import { reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import RepeaterField from './RepeaterField.vue'
import SchemaForm from '../SchemaForm.vue'
import { mountField, resetOverlays, settle, typeInto } from '../fieldTestKit.js'
import { toastState } from '@/components/ui/useToast.js'
import { t } from '@/i18n/index.js'

vi.mock('../MediaPickerDialog.vue', () => ({ default: { render: () => null } }))
let m, props, spy, open
const field = (extra = {}) => ({ k: 'points', t: 'repeater', label: 'Points', sub: [{ k: 'title', t: 'text', label: 'Title' }], ...extra })
const items = () => [{ _id: 'p1', title: 'One' }, { _id: 'p2', title: 'Two' }, { _id: 'p3', title: 'Three' }]
async function mount(modelValue = items(), extra = {}, provide = {}) {
  spy = vi.fn()
  open = reactive({})
  props = reactive({ field: field(extra), path: 'points', modelValue, 'onUpdate:modelValue': (v) => { spy(v); props.modelValue = v } })
  m = await mountField(RepeaterField, props, { provide: { schemaForm: { open }, ...provide } })
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
const rows = () => [...m.root.querySelectorAll('.rep-i')]
const heads = () => [...m.root.querySelectorAll('button.p-accordionheader')]
const titles = () => rows().map((r) => r.querySelector('.rep-tt b, .rep-tx b').textContent)
const handles = () => [...m.root.querySelectorAll('[data-sort-handle]')]
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true }))
const btn = (row, label) => row.querySelector(`button[aria-label="${label}"]`)

describe('open and close', () => {
  it('draws every item closed with its title; the header is a button that says aria-expanded', async () => {
    await mount()
    expect(titles()).toEqual(['One', 'Two', 'Three'])
    expect(heads().map((h) => h.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false'])
    expect(m.root.querySelector('input[type=text]')).toBeNull() // a closed item draws no sub-fields
    expect(m.root.querySelector('.lbl .budget').textContent).toBe('3') // the number of items in the label row
  })
  it('one item is open at a time: opening another closes the first, a second click closes the open one', async () => {
    await mount()
    heads()[0].click(); await settle()
    expect(open.points).toBe('p1')
    expect(heads().map((h) => h.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false'])
    expect(m.root.querySelectorAll('input[type=text]')).toHaveLength(1)
    heads()[2].click(); await settle()
    expect(open.points).toBe('p3')
    expect(heads().map((h) => h.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'true'])
    heads()[2].click(); await settle()
    expect(open.points).toBe(null)
    expect(m.root.querySelector('input[type=text]')).toBeNull()
  })
  it('the open item follows the context, so the page editor can open an item by its path', async () => {
    await mount()
    open.points = 'p2'; await settle()
    expect(heads()[1].getAttribute('aria-expanded')).toBe('true')
    expect(m.root.querySelector('input[type=text]').value).toBe('Two')
  })
  it('every header points aria-controls at a panel that exists (no lazy)', async () => {
    await mount()
    for (const h of heads()) expect(document.getElementById(h.getAttribute('aria-controls')), h.getAttribute('aria-controls')).toBeTruthy()
  })
  it('a sub-field edits the item and keeps the others', async () => {
    await mount()
    heads()[1].click(); await settle()
    await typeInto(m.root.querySelector('input[type=text]'), 'Two!')
    expect(spy).toHaveBeenLastCalledWith([{ _id: 'p1', title: 'One' }, { _id: 'p2', title: 'Two!' }, { _id: 'p3', title: 'Three' }])
  })
  it('the header keys of Accordion move between the headers and change no order', async () => {
    await mount()
    heads()[0].focus()
    key(heads()[0], 'ArrowDown'); await settle()
    expect(document.activeElement).toBe(heads()[1])
    expect(spy).not.toHaveBeenCalled()
  })
})

describe('the buttons beside the header', () => {
  it('has no up and down buttons; the handle, the header and the remove button are three separate stops, none inside another', async () => {
    await mount()
    const row = rows()[0]
    // the only buttons of a row besides the header: the handle and the remove button (the names «Выше» and «Ниже» are gone from the catalogue)
    expect([...row.querySelectorAll('button')].filter((b) => !b.classList.contains('p-accordionheader')).map((b) => b.getAttribute('aria-label'))).toEqual([t('ui.sort_handle_label', { name: 'One' }), t('forms.delete')])
    const handle = row.querySelector('[data-sort-handle]')
    expect(handle.tagName).toBe('BUTTON')
    expect(handle.querySelector('i.pi-bars')).toBeTruthy()
    expect(row.querySelector('button.p-accordionheader').contains(handle)).toBe(false)
    expect(row.querySelector('button.p-accordionheader button')).toBeNull() // no button in a button
    expect(btn(row, t('forms.delete'))).toBeTruthy()
    expect(row.querySelector('button.rep-add')).toBeNull()
    expect(m.root.querySelector('button.rep-add').textContent).toContain(t('forms.repeater_add'))
  })
  it('the handle moves an item by the keys, one place or to the end, and the focus stays on it', async () => {
    await mount()
    handles()[0].focus()
    key(handles()[0], 'ArrowDown'); await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p2', 'p1', 'p3'])
    expect(document.activeElement).toBe(handles()[1])
    key(handles()[1], 'End'); await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p2', 'p3', 'p1'])
    key(handles()[2], 'Home'); await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p1', 'p2', 'p3'])
    key(handles()[0], 'ArrowUp'); await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p1', 'p2', 'p3']) // the first one cannot go up
    expect(m.root.querySelector('[role=status]').textContent).toBeTruthy()
  })
  it('a moved item keeps its open state and its data', async () => {
    await mount()
    heads()[0].click(); await settle()
    handles()[0].focus()
    key(handles()[0], 'ArrowDown'); await settle()
    expect(titles()).toEqual(['Two', 'One', 'Three'])
    expect(heads()[1].getAttribute('aria-expanded')).toBe('true')
    expect(m.root.querySelector('input[type=text]').value).toBe('One')
  })
  it('Escape on the handle undoes the keyboard moves', async () => {
    await mount()
    handles()[0].focus()
    key(handles()[0], 'ArrowDown'); await settle()
    handles()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
    await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p1', 'p2', 'p3'])
  })
  describe('moving by the handle with a pointer (SPEC 13.3 I15)', () => {
    const ptr = (target, type, { x = 0, y = 0, pointerType = 'mouse' } = {}) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
      Object.defineProperty(ev, 'pointerType', { value: pointerType })
      Object.defineProperty(ev, 'pointerId', { value: 1 })
      target.dispatchEvent(ev)
    }
    const stubRects = () => {
      const orig = HTMLElement.prototype.getBoundingClientRect
      HTMLElement.prototype.getBoundingClientRect = function () {
        if (this.hasAttribute('data-sort-item')) {
          const i = [...document.querySelectorAll('[data-sort-item]')].indexOf(this)
          return { left: 0, right: 300, top: i * 60, bottom: i * 60 + 56, width: 300, height: 56, x: 0, y: i * 60 }
        }
        return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
      }
      return () => { HTMLElement.prototype.getBoundingClientRect = orig }
    }
    const ids = () => props.modelValue.map((x) => x._id)
    it.each(['mouse', 'touch'])('a drag with %s moves the first item to the end: one change on release, the open item stays open', async (pointerType) => {
      const restore = stubRects()
      try {
        await mount()
        heads()[0].click(); await settle()
        spy.mockClear()
        ptr(handles()[0], 'pointerdown', { x: 5, y: 5, pointerType })
        ptr(window, 'pointermove', { x: 5, y: 130, pointerType })
        await settle()
        expect(spy).not.toHaveBeenCalled()
        ptr(window, 'pointerup', { x: 5, y: 130, pointerType })
        await settle()
        expect(spy).toHaveBeenCalledTimes(1)
        expect(ids()).toEqual(['p2', 'p3', 'p1'])
        expect(heads().map((h) => h.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'true'])
        expect(m.root.querySelector('input[type=text]').value).toBe('One')
      } finally { restore() }
    })
    it('Escape during a drag puts the order back and changes nothing', async () => {
      const restore = stubRects()
      try {
        await mount()
        ptr(handles()[0], 'pointerdown', { x: 5, y: 5 })
        ptr(window, 'pointermove', { x: 5, y: 130 })
        await settle()
        const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
        window.dispatchEvent(esc); await settle()
        ptr(window, 'pointerup', { x: 5, y: 130 }); await settle()
        expect(esc.defaultPrevented).toBe(true)
        expect(spy).not.toHaveBeenCalled()
        expect(ids()).toEqual(['p1', 'p2', 'p3'])
      } finally { restore() }
    })
    it('a release without a move changes nothing (the neighbouring unchanged case)', async () => {
      const restore = stubRects()
      try {
        await mount()
        ptr(handles()[1], 'pointerdown', { x: 5, y: 65 })
        ptr(window, 'pointerup', { x: 5, y: 65 }); await settle()
        expect(spy).not.toHaveBeenCalled()
      } finally { restore() }
    })
  })
  it('Escape still undoes ArrowUp, Home and End when the browser blurs the moved handle (Chrome)', async () => {
    const orig = { ib: Node.prototype.insertBefore, ac: Node.prototype.appendChild }
    const wrap = (fn) => function (...a) { const n = a[0]; const ae = document.activeElement; const was = n.contains(ae); const r = fn.apply(this, a); if (was) ae.dispatchEvent(new FocusEvent('blur')); return r }
    for (const [press, from] of [['ArrowUp', 2], ['Home', 2], ['End', 0]]) {
      await mount()
      Node.prototype.insertBefore = wrap(orig.ib); Node.prototype.appendChild = wrap(orig.ac)
      try {
        handles()[from].focus()
        key(handles()[from], press); await settle()
        expect(props.modelValue.map((x) => x._id), press).not.toEqual(['p1', 'p2', 'p3'])
        const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
        document.activeElement.dispatchEvent(esc); await settle()
        expect(esc.defaultPrevented, press).toBe(true)
        expect(props.modelValue.map((x) => x._id), press).toEqual(['p1', 'p2', 'p3'])
      } finally { Node.prototype.insertBefore = orig.ib; Node.prototype.appendChild = orig.ac }
      m.unmount(); m = null
    }
  })
  it('remove takes the item away and a toast brings it back to its place', async () => {
    await mount()
    btn(rows()[1], t('forms.delete')).click(); await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p1', 'p3'])
    const toast = toastState.items.at(-1)
    expect(toast.message).toBe(t('forms.repeater_removed'))
    toast.undo(); await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p1', 'p2', 'p3'])
    expect(props.modelValue[1]).toEqual({ _id: 'p2', title: 'Two' })
  })
  it('add puts a new item at the end, opens it and focuses its first control', async () => {
    await mount(items(), { sub: [{ k: 'title', t: 'text', label: 'Title' }] })
    m.root.querySelector('button.rep-add').click(); await settle(); await settle()
    expect(props.modelValue).toHaveLength(4)
    const added = props.modelValue[3]
    expect(added._id).toBeTruthy()
    expect(open.points).toBe(added._id)
    expect(document.activeElement).toBe(m.root.querySelectorAll('input[type=text]')[0])
    expect(heads()[3].getAttribute('aria-expanded')).toBe('true')
  })
  it('duplicate (field.dup) puts a copy with a new id under the original and opens it; its toast removes the copy again', async () => {
    await mount(items(), { dup: true })
    btn(rows()[0], t('forms.repeater_duplicate')).click(); await settle()
    expect(props.modelValue.map((x) => x.title)).toEqual(['One', 'One', 'Two', 'Three'])
    const [a, copy] = props.modelValue
    expect(copy._id).not.toBe(a._id)
    expect(open.points).toBe(copy._id)
    toastState.items.at(-1).undo(); await settle()
    expect(props.modelValue.map((x) => x._id)).toEqual(['p1', 'p2', 'p3'])
  })
  it('no duplicate button without field.dup', async () => {
    await mount()
    expect(btn(rows()[0], t('forms.repeater_duplicate'))).toBeNull()
  })
})

describe('an empty repeater and a read-only form', () => {
  it('an empty list says so in a calm note, not an alert', async () => {
    await mount([])
    const note = m.root.querySelector('.p-message')
    expect(note.textContent).toContain(t('forms.repeater_empty'))
    expect(note.getAttribute('role')).toBe('note')
    expect(note.getAttribute('aria-live')).toBe('off')
    expect(m.root.querySelector('[role=alert]')).toBeNull()
  })
  it('a read-only form draws the items as a plain list, all open, with no Accordion, no handle and no buttons', async () => {
    await mount(items(), { dup: true }, { formReadonly: { value: true } })
    expect(m.root.querySelector('.p-accordion')).toBeNull()
    expect(rows()).toHaveLength(3)
    expect(m.root.querySelectorAll('input[type=text]')).toHaveLength(3)
    expect(handles()).toHaveLength(0)
    expect(m.root.querySelector('button.rep-add')).toBeNull()
    expect(m.root.querySelectorAll('.rep button')).toHaveLength(0)
    expect(titles()).toEqual(['One', 'Two', 'Three'])
  })
})

describe('inside a form', () => {
  it('focusField opens the item on the way and focuses the sub-field', async () => {
    const model = reactive({ points: items() })
    m = await mountField(SchemaForm, reactive({ schema: [field()], modelValue: model, 'onUpdate:modelValue': (v) => { model.points = v.points } }))
    const form = m.vm
    expect(await form.focusField('points.2.title')).toBe(true)
    await settle()
    expect(document.activeElement.tagName).toBe('INPUT')
    expect(document.activeElement.value).toBe('Three')
    expect(m.root.querySelectorAll('button.p-accordionheader')[2].getAttribute('aria-expanded')).toBe('true')
  })
})
