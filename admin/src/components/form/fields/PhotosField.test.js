// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PhotosField from './PhotosField.vue'
import { mountField, resetOverlays, settle, typeInto } from '../fieldTestKit.js'
import { t } from '@/i18n/index.js'

vi.mock('../MediaPickerDialog.vue', () => ({ default: { emits: ['pick', 'update:open'], props: ['open'], render() { return null } } }))
let m, props
async function mount(initial) {
  props = reactive({ field: { k: 'photos', label: 'Фото' }, path: 'photos', modelValue: initial, 'onUpdate:modelValue': (v) => { props.modelValue = v } })
  m = await mountField(PhotosField, props)
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
const handles = () => [...m.root.querySelectorAll('[data-sort-handle]')]
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true }))
const alts = () => [...m.root.querySelectorAll('input[type=text]')].map((i) => i.value)

describe('rows', () => {
  it('edits each alt independently and keeps it with its photo after moving by the handle and remounting', async () => {
    await mount(['/a.jpg', { src: '/b.jpg', alt: 'Б', caption: 'Keep' }])
    const inputs = m.root.querySelectorAll('input[type=text]')
    expect(inputs).toHaveLength(2)
    await typeInto(inputs[0], 'А')
    await typeInto(m.root.querySelectorAll('input[type=text]')[1], 'Б новое')
    key(handles()[0], 'ArrowDown') // the keyboard move of the first photo one place down
    await settle()
    expect(props.modelValue).toEqual([{ src: '/b.jpg', alt: 'Б новое', caption: 'Keep' }, { src: '/a.jpg', alt: 'А' }])
    expect(alts()).toEqual(['Б новое', 'А'])
    const saved = JSON.parse(JSON.stringify(props.modelValue))
    m.unmount()
    await mount(saved)
    expect(alts()).toEqual(['Б новое', 'А'])
  })

  it('leaves legacy string values unchanged until their alt is edited', async () => {
    const initial = ['/a.jpg', { src: '/b.jpg', alt: '' }]
    await mount(initial)
    expect(props.modelValue).toEqual(initial)
    expect(m.root.querySelectorAll('label[for]').length).toBeGreaterThanOrEqual(2)
    await typeInto(m.root.querySelectorAll('input[type=text]')[0], 'Подпись')
    expect(props.modelValue).toEqual([{ src: '/a.jpg', alt: 'Подпись' }, { src: '/b.jpg', alt: '' }])
  })

  it('has no up and down buttons: one handle per photo, the remove button stays, the add button is marked for focus', async () => {
    await mount(['/a.jpg', '/b.jpg', '/c.jpg'])
    expect(handles()).toHaveLength(3)
    expect(m.root.querySelector('[data-photo-down]')).toBeNull()
    expect(m.root.querySelectorAll(`button[aria-label="${t('forms.photos_remove')}"]`)).toHaveLength(3)
    expect(m.root.querySelector('button[data-focus-target]').textContent).toContain(t('forms.photos_add'))
    expect(handles()[0].querySelector('i.pi-bars')).toBeTruthy()
    m.root.querySelectorAll(`button[aria-label="${t('forms.photos_remove')}"]`)[1].click()
    await settle()
    expect(props.modelValue).toEqual(['/a.jpg', '/c.jpg'])
  })
})

describe('moving by the handle (SPEC 13.3 I15)', () => {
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
        const i = [...this.parentElement.querySelectorAll('[data-sort-item]')].indexOf(this)
        return { left: 0, right: 300, top: i * 60, bottom: i * 60 + 56, width: 300, height: 56, x: 0, y: i * 60 }
      }
      return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
    }
    return () => { HTMLElement.prototype.getBoundingClientRect = orig }
  }
  const srcs = () => props.modelValue.map((p) => (typeof p === 'string' ? p : p.src))

  it.each(['mouse', 'touch'])('a drag with %s moves the first photo to the end: one change on release', async (pointerType) => {
    const restore = stubRects()
    try {
      await mount(['/a.jpg', '/b.jpg', '/c.jpg'])
      const spy = vi.fn(); props['onUpdate:modelValue'] = (v) => { spy(v); props.modelValue = v }
      ptr(handles()[0], 'pointerdown', { x: 5, y: 5, pointerType })
      ptr(window, 'pointermove', { x: 5, y: 130, pointerType })
      await settle()
      expect(spy).not.toHaveBeenCalled() // the order is a draft until release
      ptr(window, 'pointerup', { x: 5, y: 130, pointerType })
      await settle()
      expect(spy).toHaveBeenCalledTimes(1)
      expect(srcs()).toEqual(['/b.jpg', '/c.jpg', '/a.jpg'])
    } finally { restore() }
  })

  it('Escape during a drag puts the order back and changes nothing', async () => {
    const restore = stubRects()
    try {
      await mount(['/a.jpg', '/b.jpg', '/c.jpg'])
      const spy = vi.fn(); props['onUpdate:modelValue'] = (v) => { spy(v); props.modelValue = v }
      ptr(handles()[0], 'pointerdown', { x: 5, y: 5 })
      ptr(window, 'pointermove', { x: 5, y: 130 })
      await settle()
      const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
      window.dispatchEvent(esc)
      await settle()
      ptr(window, 'pointerup', { x: 5, y: 130 })
      await settle()
      expect(esc.defaultPrevented).toBe(true)
      expect(spy).not.toHaveBeenCalled()
      expect(srcs()).toEqual(['/a.jpg', '/b.jpg', '/c.jpg'])
    } finally { restore() }
  })

  it('arrows, Home and End on the handle move one photo and say where it went; Escape undoes the keyboard moves', async () => {
    await mount(['/a.jpg', '/b.jpg', '/c.jpg'])
    handles()[0].focus()
    key(handles()[0], 'End'); await settle()
    expect(srcs()).toEqual(['/b.jpg', '/c.jpg', '/a.jpg'])
    expect(m.root.querySelector('[role=status]').textContent).toContain('3')
    expect(document.activeElement).toBe(handles()[2]) // the focus stays on the moved photo
    key(handles()[2], 'ArrowUp'); await settle()
    expect(srcs()).toEqual(['/b.jpg', '/a.jpg', '/c.jpg'])
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
    handles()[1].dispatchEvent(esc)
    await settle()
    expect(srcs()).toEqual(['/a.jpg', '/b.jpg', '/c.jpg'])
  })

  it('Escape still undoes ArrowUp, Home and End when the browser blurs the moved handle (Chrome)', async () => {
    const orig = { ib: Node.prototype.insertBefore, ac: Node.prototype.appendChild }
    const wrap = (fn) => function (...a) { const n = a[0]; const ae = document.activeElement; const was = n.contains(ae); const r = fn.apply(this, a); if (was) ae.dispatchEvent(new FocusEvent('blur')); return r }
    for (const [name, press, from] of [['ArrowUp', 'ArrowUp', 2], ['Home', 'Home', 2], ['End', 'End', 0]]) {
      await mount(['/a.jpg', '/b.jpg', '/c.jpg'])
      Node.prototype.insertBefore = wrap(orig.ib); Node.prototype.appendChild = wrap(orig.ac)
      try {
        handles()[from].focus()
        key(handles()[from], press); await settle()
        expect(srcs(), name).not.toEqual(['/a.jpg', '/b.jpg', '/c.jpg'])
        const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
        document.activeElement.dispatchEvent(esc); await settle()
        expect(esc.defaultPrevented, name).toBe(true)
        expect(srcs(), name).toEqual(['/a.jpg', '/b.jpg', '/c.jpg'])
      } finally { Node.prototype.insertBefore = orig.ib; Node.prototype.appendChild = orig.ac }
      m.unmount(); m = null
    }
  })

  it('photos with the same address keep their own alt when one moves', async () => {
    await mount([{ src: '/a.jpg', alt: 'one' }, { src: '/a.jpg', alt: 'two' }])
    handles()[0].focus()
    key(handles()[0], 'ArrowDown'); await settle()
    expect(props.modelValue.map((p) => p.alt)).toEqual(['two', 'one'])
  })
})
