// @vitest-environment jsdom
// P8: OVERLAY_SELECTOR against the real DOM of every overlay and panel; z-index grows with nested opening; mixed layers with reversed DOM order.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import Popover from 'primevue/popover'
import Menu from 'primevue/menu'
import Select from 'primevue/select'
import MultiSelect from 'primevue/multiselect'
import DatePicker from 'primevue/datepicker'
import AutoComplete from 'primevue/autocomplete'
import ColorPicker from 'primevue/colorpicker'
import TreeSelect from 'primevue/treeselect'
import CascadeSelect from 'primevue/cascadeselect'
import TieredMenu from 'primevue/tieredmenu'
import ContextMenu from 'primevue/contextmenu'
import ConfirmPopup from 'primevue/confirmpopup'
import { useConfirm as usePrimeConfirm } from 'primevue/useconfirm'
import { confirm } from './confirmAdapter.js'
import { toast } from './toastAdapter.js'
import { OVERLAY_SELECTOR, IGNORED_SELECTOR, overlayCandidates, topCandidate } from './overlayStack.js'
import { mountProto } from '../testing.js'
import AppOverlaysProto from './AppOverlaysProto.vue'
import { makeLower, appWith } from './fixtures.js'
import { mountRender, pressEscape, resetAll, settle } from './harness.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; resetAll() })

const z = (el) => parseInt(getComputedStyle(el).zIndex, 10) || 0
const anchor = () => { const b = document.createElement('button'); document.body.firstElementChild.append(b); return b }

// name -> { class that PrimeVue puts on the direct child of body, how to open it }
const KINDS = {
  'Dialog (modal)': { cls: 'p-dialog-mask', mount: (r) => h(Dialog, { visible: true, header: 'D', modal: true }, () => 'x') },
  'Drawer right (modal)': { cls: 'p-drawer-mask', mount: () => h(Drawer, { visible: true, position: 'right', modal: true }, () => 'x') },
  'Drawer left (modeless, I20)': { cls: 'p-drawer-mask', mount: () => h(Drawer, { visible: true, position: 'left', modal: false, dismissable: false }, () => 'x') },
  'Drawer bottom (sheet)': { cls: 'p-drawer-mask', mount: () => h(Drawer, { visible: true, position: 'bottom' }, () => 'x') },
  Popover: { cls: 'p-popover', mount: (r) => h(Popover, { ref: r }, () => 'x'), open: (r) => r.value.show({ currentTarget: anchor() }) },
  'Menu popup': { cls: 'p-menu-overlay', mount: (r) => h(Menu, { ref: r, popup: true, model: [{ label: 'x' }] }), open: (r) => r.value.show({ currentTarget: anchor() }) },
  Select: { cls: 'p-select-overlay', mount: (r) => h(Select, { ref: r, options: ['a'] }), open: (r) => r.value.show() },
  MultiSelect: { cls: 'p-multiselect-overlay', mount: (r) => h(MultiSelect, { ref: r, options: ['a'] }), open: (r) => r.value.show() },
  DatePicker: { cls: 'p-datepicker-panel', mount: () => h(DatePicker, { inputId: 'dp' }), open: () => document.querySelector('#dp').click() },
  AutoComplete: { cls: 'p-autocomplete-overlay', mount: (r) => h(AutoComplete, { ref: r, suggestions: ['a'] }), open: (r) => r.value.show() },
  ColorPicker: { cls: 'p-colorpicker-panel', mount: () => h(ColorPicker), open: () => document.querySelector('.p-colorpicker-preview').click() },
  TreeSelect: { cls: 'p-treeselect-overlay', mount: (r) => h(TreeSelect, { ref: r, options: [{ key: '1', label: 'a' }] }), open: (r) => r.value.show() },
  CascadeSelect: { cls: 'p-cascadeselect-overlay', mount: (r) => h(CascadeSelect, { ref: r, options: [{ label: 'a', items: [{ label: 'b' }] }], optionLabel: 'label', optionGroupLabel: 'label', optionGroupChildren: ['items'] }), open: (r) => r.value.show() },
  'TieredMenu popup': { cls: 'p-tieredmenu-overlay', mount: (r) => h(TieredMenu, { ref: r, popup: true, model: [{ label: 'x' }] }), open: (r) => r.value.show({ currentTarget: anchor() }) },
  ContextMenu: { cls: 'p-contextmenu', mount: (r) => h(ContextMenu, { ref: r, model: [{ label: 'x' }] }), open: (r) => r.value.show(new MouseEvent('contextmenu', { clientX: 4, clientY: 4 })) },
}

describe('OVERLAY_SELECTOR matches the real DOM of every overlay as exactly one direct child of body with a computed z-index', () => {
  it.each(Object.entries(KINDS))('%s', async (name, kind) => {
    const r = ref(null)
    mounted = await mountRender(() => h('div', [kind.mount(r)]))
    kind.open?.(r)
    await settle()
    const found = overlayCandidates()
    expect(found.length, `${name}: candidates ${found.map((e) => e.className)}`).toBe(1)
    expect(found[0].parentElement).toBe(document.body)
    expect(found[0].classList.contains(kind.cls)).toBe(true)
    expect(z(found[0])).toBeGreaterThan(1000) // PrimeVue starts at 1000 / 1100 and counts up
    expect(topCandidate()).toBe(found[0])
  })

  it('ConfirmPopup', async () => {
    const Host = { setup() { const c = usePrimeConfirm(); return () => h('div', [h(ConfirmPopup), h('button', { id: 'cp', onClick: (e) => c.require({ target: e.currentTarget, message: 'Sure?' }) }, 'go')]) } }
    mounted = await mountProto(Host)
    document.querySelector('#cp').click()
    await settle()
    const found = overlayCandidates()
    expect(found.length).toBe(1)
    expect(found[0].classList.contains('p-confirmpopup')).toBe(true)
    expect(z(found[0])).toBeGreaterThan(1000)
  })

  it('ConfirmDialog (through the adapter) is a .p-dialog-mask with the layer attribute inside', async () => {
    mounted = await mountRender(appWith(() => []))
    confirm({ title: 'T' })
    await settle()
    const found = overlayCandidates()
    expect(found.length).toBe(1)
    expect(found[0].classList.contains('p-dialog-mask')).toBe(true)
    expect(found[0].querySelector('[data-itk-layer][role=alertdialog]')).not.toBeNull()
  })

  it('Tooltip and Toast are in body but never candidates (IGNORED_SELECTOR)', async () => {
    mounted = await mountRender(appWith(() => []))
    toast.show('Saved', { timeout: 60000 })
    const t = document.createElement('div')
    t.className = 'p-tooltip p-component'
    t.style.zIndex = '99999'
    document.body.append(t)
    await settle()
    const toastEl = document.querySelector('.p-toast')
    expect(toastEl).not.toBeNull()
    expect(toastEl.parentElement).toBe(document.body)
    expect(toastEl.matches(IGNORED_SELECTOR) && t.matches(IGNORED_SELECTOR)).toBe(true)
    expect(overlayCandidates()).toEqual([])
    expect(topCandidate()).toBeNull()
  })

  it('nothing inside the page content matches (the selector is used on body children only, but a stray class would be a false positive)', async () => {
    mounted = await mountRender(() => h('div', { class: 'page' }, [h(Select, { options: ['a'] }), h(DatePicker), h(Menu, { popup: true, model: [] })]))
    expect(document.querySelectorAll(OVERLAY_SELECTOR).length).toBe(0)
  })
})

describe('z-index grows with nested opening', () => {
  it('Dialog > Select > MultiSelect > Drawer > Popover > Menu > ConfirmDialog: each next candidate is above the previous', async () => {
    const sel = ref(null), ms = ref(null), pop = ref(null), menu = ref(null)
    const dialogOpen = ref(true)
    const drawerOpen = ref(false)
    mounted = await mountRender(() => h('div', [
      h(Select, { ref: sel, options: ['a'] }),
      h(MultiSelect, { ref: ms, options: ['a'] }),
      h(Popover, { ref: pop }, () => 'p'),
      h(Menu, { ref: menu, popup: true, model: [{ label: 'x' }] }),
      h(Dialog, { visible: dialogOpen.value, header: 'D', modal: true }, () => 'x'),
      h(Drawer, { visible: drawerOpen.value, position: 'right' }, () => 'x'),
      h(AppOverlaysProto),
    ]))
    const seen = []
    const note = (label) => { const top = topCandidate(); seen.push([label, z(top), top.className.split(' ')[0]]) }
    await settle(); note('Dialog')
    sel.value.show(); await settle(); note('Select')
    ms.value.show(); await settle(); note('MultiSelect')
    drawerOpen.value = true; await settle(); note('Drawer')
    pop.value.show({ currentTarget: anchor() }); await settle(); note('Popover')
    menu.value.show({ currentTarget: anchor() }); await settle(); note('Menu')
    confirm({ title: 'T' }); await settle(); note('ConfirmDialog')
    const zs = seen.map((s) => s[1])
    expect(zs, JSON.stringify(seen)).toEqual([...zs].sort((a, b) => a - b))
    expect(new Set(zs).size).toBe(zs.length)
    expect(seen.at(-1)[2]).toBe('p-dialog-mask')
    // every candidate is a direct child of body and has its own z-index
    overlayCandidates().forEach((el) => { expect(el.parentElement).toBe(document.body); expect(z(el)).toBeGreaterThan(0) })
  })
})

describe('mixed layers with the reversed DOM order', () => {
  it('a confirmation from AppOverlays (mounted first, so first in body) over a screen Drawer closes first, then the Drawer, one by one', async () => {
    const state = { open: ref(true) }
    const Lower = makeLower('drawer', state)
    mounted = await mountRender(appWith(() => [h(Lower)]))
    const answer = confirm({ title: 'Remove?', danger: true })
    await settle()
    const order = [...document.body.children].filter((e) => e.matches(OVERLAY_SELECTOR))
    expect(order.map((e) => e.className.split(' ')[0])).toEqual(['p-dialog-mask', 'p-drawer-mask']) // DOM: confirmation first
    expect(topCandidate()).toBe(order[0]) // yet the confirmation is on top
    pressEscape()
    await settle()
    expect(await answer).toBe(false)
    expect(state.open.value).toBe(true)
    pressEscape()
    await settle()
    expect(state.open.value).toBe(false)
  })
})
