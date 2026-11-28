// @vitest-environment jsdom
// SPEC 7.1 "Tests" (replaces focus.test.js): one press, one layer; Select with filter in Dialog; Tooltip; focus return; touch rule; mixed layers; the old overlays in the same stack.
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { Teleport, defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import Menu from 'primevue/menu'
import Select from 'primevue/select'
import DatePicker from 'primevue/datepicker'
import Tooltip from 'primevue/tooltip'
import { vp } from '@/utils/viewport.js'
import { hasOpenOverlay, IGNORED_SELECTOR, OVERLAY_SELECTOR, topCandidate, useLayer, useOverlay } from './overlayStack.js'
import { makeLower, mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
// let running transitions finish first: their after-leave hooks would otherwise fire inside the next test
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

describe('one press, one layer', () => {
  it('closes only the layer opened last and calls its close() once', async () => {
    const a = { open: ref(true) }
    const b = { open: ref(false) }
    const closeA = vi.fn()
    const closeB = vi.fn()
    const A = makeLower('dialog', a, { onClose: closeA })
    const B = makeLower('drawer', b, { onClose: closeB, content: () => [h('input', { id: 'b-input', value: 'b' })] })
    mounted = await mountRender(() => [h(A), h(B)])
    b.open.value = true
    await settle()
    pressEscape()
    await settle()
    expect(closeB).toHaveBeenCalledTimes(1)
    expect(closeA).not.toHaveBeenCalled()
    expect(b.open.value).toBe(false)
    expect(a.open.value).toBe(true)
    pressEscape()
    await settle()
    expect(closeA).toHaveBeenCalledTimes(1)
    expect(a.open.value).toBe(false)
  })

  it('a layer mounted earlier but opened later is closed first (z-index, not DOM order)', async () => {
    const a = { open: ref(false) }
    const b = { open: ref(false) }
    const A = makeLower('drawer', a, { content: () => [h('i', { class: 'mark-a' })] })
    const B = makeLower('drawer', b, { content: () => [h('i', { class: 'mark-b' })] })
    mounted = await mountRender(() => [h(A), h(B)]) // A is mounted first, so its Portal sits earlier in body
    b.open.value = true
    await settle()
    a.open.value = true
    await settle()
    const masks = [...document.querySelectorAll('.p-drawer-mask')]
    expect(masks.map((m) => m.querySelector('i').className)).toEqual(['mark-a', 'mark-b']) // DOM order: A then B
    pressEscape()
    await settle()
    expect(a.open.value).toBe(false) // yet A was opened last
    expect(b.open.value).toBe(true)
  })

  it('on an equal z-index the layer opened later wins, not the one later in DOM', () => {
    const closeFirst = vi.fn()
    const closeSecond = vi.fn()
    const first = useLayer({ close: closeFirst })
    const second = useLayer({ close: closeSecond })
    const mk = (layer) => {
      const el = document.createElement('div')
      el.className = 'modal'
      el.setAttribute('data-itk-layer', layer.id)
      document.body.append(el)
    }
    mk(first) // DOM: first, second
    mk(second)
    second.bind.onShow() // opened: second, then first
    first.bind.onShow()
    pressEscape(document.body)
    expect(closeFirst).toHaveBeenCalledTimes(1)
    expect(closeSecond).not.toHaveBeenCalled()
  })

  it('a layer that fired hide but still plays its leave animation does not shadow the layer below', () => {
    const closeBelow = vi.fn()
    const closeLeaving = vi.fn()
    const below = useLayer({ close: closeBelow })
    const leaving = useLayer({ close: closeLeaving })
    const mk = (layer, z) => {
      const el = document.createElement('div')
      el.className = 'modal'
      el.setAttribute('data-itk-layer', layer.id)
      el.style.zIndex = String(z)
      document.body.append(el)
      layer.bind.onShow()
    }
    mk(below, 1100)
    mk(leaving, 1200)
    leaving.bind.onHide() // the element stays in DOM, as during the leave transition
    pressEscape(document.body)
    expect(closeLeaving).not.toHaveBeenCalled()
    expect(closeBelow).toHaveBeenCalledTimes(1)
  })

  it('an Escape that something else already took (defaultPrevented) closes nothing, the next one does', () => {
    const close = vi.fn()
    const layer = useLayer({ close })
    const el = document.createElement('div')
    el.className = 'modal'
    el.setAttribute('data-itk-layer', layer.id)
    document.body.append(el)
    layer.bind.onShow()
    const taker = (e) => e.preventDefault() // what useSortableList does on window in the capture phase
    window.addEventListener('keydown', taker, true)
    const first = pressEscape(document.body)
    window.removeEventListener('keydown', taker, true)
    expect(first.defaultPrevented).toBe(true)
    expect(close).not.toHaveBeenCalled()
    pressEscape(document.body)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('a composing key (IME) and a key other than Escape do nothing; an unregistered overlay is left to its component', () => {
    const close = vi.fn()
    const layer = useLayer({ close })
    const el = document.createElement('div')
    el.className = 'modal'
    el.setAttribute('data-itk-layer', layer.id)
    document.body.append(el)
    layer.bind.onShow()
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true }))
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(close).not.toHaveBeenCalled()
    el.remove()
    layer.unregister()
    const panel = document.createElement('div')
    panel.className = 'p-select-overlay' // a panel of Select: nobody registered it
    document.body.append(panel)
    const event = pressEscape(document.body)
    expect(event.defaultPrevented).toBe(false)
  })
})

describe('negative control and Menu initial focus', () => {
  it('PrimeVue alone (closeOnEscape left on): one Escape closes the Dialog and the Drawer above it together', async () => {
    const dlg = ref(true)
    const drw = ref(false)
    mounted = await mountRender(() => [
      h(Dialog, { visible: dlg.value, 'onUpdate:visible': (v) => { dlg.value = v }, header: 'D', modal: true }, () => 'x'),
      h(Drawer, { visible: drw.value, 'onUpdate:visible': (v) => { drw.value = v } }, () => 'x'),
    ])
    drw.value = true
    await settle()
    pressEscape()
    await settle()
    expect(drw.value).toBe(false)
    expect(dlg.value).toBe(false) // the reason for the coordinator
  })

  const menuCase = async (remember) => {
    const menu = ref(null)
    const C = defineComponent({
      setup() {
        const layer = useLayer({ initial: '.p-menu-item:nth-child(2) .p-menu-item-link', close: () => menu.value.hide() })
        const open = (e) => { if (remember) layer.remember(e.currentTarget); menu.value.toggle(e) }
        return () => [h('button', { id: 'a', onClick: open }, 'a'), h(Menu, { ref: menu, popup: true, model: [{ label: 'One' }, { label: 'Two' }], ...layer.bind })]
      },
    })
    mounted = await mountRender(() => h(C))
    const a = document.querySelector('#a')
    a.focus()
    a.click()
    await settle()
    return a
  }

  it('initial moves the focus of a Menu popup from its list (focused before `show`) to the wanted item; remember() brings it back on Escape', async () => {
    const a = await menuCase(true)
    expect(document.activeElement?.textContent).toBe('Two')
    pressEscape()
    await settle()
    expect(document.activeElement).toBe(a)
  })

  it('without remember(el) a Menu popup cannot return focus: Menu focused its list before `show`, so the fallback (activeElement outside the layer) finds nothing', async () => {
    const a = await menuCase(false)
    expect(document.activeElement?.textContent).toBe('Two')
    pressEscape()
    await settle()
    expect(document.activeElement).not.toBe(a) // why ActionMenu and PopoverSheet call layer.remember(event.currentTarget)
  })
})

describe('Select with filter and DatePicker inside a Dialog', () => {
  const field = () => [
    h(Select, { inputId: 'sel', options: ['alpha', 'beta'], filter: true, placeholder: 'Pick' }),
    h(DatePicker, { inputId: 'dp', placeholder: 'Date' }),
  ]

  it('Select filter: the first Escape closes the panel, the second closes the Dialog; the typed value stays', async () => {
    const state = { open: ref(true) }
    const closeDialog = vi.fn()
    const Lower = makeLower('dialog', state, { onClose: closeDialog, content: () => [h('input', { id: 'name', value: 'unsaved name' }), ...field()] })
    mounted = await mountRender(() => [h(Lower)])
    document.querySelector('.p-select').click()
    await settle()
    const panel = document.querySelector('.p-select-overlay')
    expect(panel).not.toBeNull()
    const filter = panel.querySelector('.p-select-filter')
    filter.focus()
    const first = pressEscape(filter)
    await settle()
    expect(first.defaultPrevented).toBe(true) // the Select handled it
    expect(document.querySelector('.p-select-overlay')).toBeNull()
    expect(state.open.value).toBe(true)
    expect(closeDialog).not.toHaveBeenCalled()
    expect(document.querySelector('#name').value).toBe('unsaved name')
    pressEscape()
    await settle()
    expect(closeDialog).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
  })

  it('DatePicker panel: the first Escape closes the panel, the second closes the Dialog', async () => {
    const state = { open: ref(true) }
    const Lower = makeLower('dialog', state, { content: () => field() })
    mounted = await mountRender(() => [h(Lower)])
    const input = document.querySelector('#dp')
    input.focus()
    input.click()
    await settle()
    expect(document.querySelector('.p-datepicker-panel')).not.toBeNull()
    pressEscape()
    await settle()
    expect(document.querySelector('.p-datepicker-panel')).toBeNull()
    expect(state.open.value).toBe(true)
    pressEscape()
    await settle()
    expect(state.open.value).toBe(false)
  })
})

describe('Tooltip', () => {
  it('a visible Tooltip (last child of body, highest z-index) does not stop Escape from closing the layer', async () => {
    const state = { open: ref(true) }
    const Lower = makeLower('dialog', state, { content: () => [withDirectives(h('button', { id: 'tip' }, 'Hover'), [[Tooltip, 'Hint']])] })
    mounted = await mountRender(() => [h(Lower)])
    const button = document.querySelector('#tip')
    button.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }))
    await settle()
    const tip = document.querySelector('.p-tooltip')
    expect(tip).not.toBeNull()
    expect(document.body.lastElementChild).toBe(tip) // tooltip/index.mjs appends it last
    expect(hasOpenOverlay()).toBe(true) // the Dialog, not the tooltip
    pressEscape(button)
    await settle()
    expect(state.open.value).toBe(false)
  })
})

describe('focus return (Drawer does not return focus itself, the coordinator does)', () => {
  it('Drawer: focus goes back to the element that had it before opening', async () => {
    const state = { open: ref(false) }
    const Lower = makeLower('drawer', state)
    mounted = await mountRender(() => [h('button', { id: 'opener' }, 'Open'), h(Lower)])
    const opener = document.querySelector('#opener')
    opener.focus()
    state.open.value = true
    await settle()
    expect(document.activeElement).not.toBe(opener)
    pressEscape()
    await settle()
    expect(state.open.value).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('Dialog (restoreFocus false): PrimeVue returns the focus itself, the coordinator does not move it', async () => {
    const state = { open: ref(false) }
    const Lower = makeLower('dialog', state)
    mounted = await mountRender(() => [h('button', { id: 'opener' }, 'Open'), h(Lower)])
    const opener = document.querySelector('#opener')
    opener.focus()
    state.open.value = true
    await settle()
    pressEscape()
    await settle()
    expect(document.activeElement).toBe(opener)
  })
})

describe('initial focus and the touch rule (SPEC 7.4)', () => {
  const open = async (value) => {
    const state = { open: ref(false) }
    const Lower = makeLower('dialog', state, {
      initial: '#name',
      content: () => [h('input', { id: 'name', value }), h('button', { id: 'second', type: 'button' }, 'Second')],
    })
    mounted = await mountRender(() => [h('button', { id: 'opener' }, 'Open'), h(Lower)])
    document.querySelector('#opener').focus()
    state.open.value = true
    await settle()
  }

  it('mouse: the initial text field is focused even when filled', async () => {
    await open('filled')
    expect(document.activeElement?.id).toBe('name')
  })

  it('finger: a filled text field is not focused, the first non-text control of the layer is', async () => {
    vp.touch = true
    await open('filled')
    expect(document.activeElement?.id).not.toBe('name')
    expect(document.activeElement?.tagName).toBe('BUTTON')
    expect(document.activeElement?.closest('.p-hidden-accessible')).toBeNull()
    // DOM order: the cross of the header comes before the content, so a plain `initial` on a filled field lands on the cross;
    // screens that want better return `[data-initial]` on Cancel from a function `initial`
    expect(document.activeElement?.classList.contains('p-dialog-close-button')).toBe(true)
  })

  it('finger: an empty text field is focused', async () => {
    vp.touch = true
    await open('')
    expect(document.activeElement?.id).toBe('name')
  })

  it('a phone width counts as touch as well', async () => {
    vp.phone = true
    await open('filled')
    expect(document.activeElement?.id).not.toBe('name')
  })
})

describe('mixed layers: an old overlay (.modal with data-itk-layer) after a PrimeVue Dialog in DOM', () => {
  it('the Dialog has the greater z-index and closes first, then the old overlay', async () => {
    const state = { open: ref(true) }
    const Lower = makeLower('dialog', state)
    mounted = await mountRender(() => [h(Lower)])
    const closeOld = vi.fn()
    const old = useLayer({ close: closeOld })
    const el = document.createElement('div')
    el.className = 'modal' // legacy: z-index 150-200, appended after the Dialog in DOM
    el.setAttribute('data-itk-layer', old.id)
    el.style.zIndex = '200'
    document.body.append(el)
    old.bind.onShow()
    pressEscape()
    await settle()
    expect(state.open.value).toBe(false)
    expect(closeOld).not.toHaveBeenCalled()
    pressEscape()
    expect(closeOld).toHaveBeenCalledTimes(1)
  })
})

describe('useOverlay: the old Modal, Drawer and Popover in the same stack (until stage 8)', () => {
  // an old overlay: a root element in body that exists while open, as <Teleport to="body"><div v-if="open" ref="el">
  const oldOverlay = (open, onEsc, options = {}) => defineComponent({
    setup() {
      const el = ref(null)
      useOverlay(el, open, { onEsc, ...options })
      return () => h(Teleport, { to: 'body' }, open.value ? [h('div', { ref: el, class: options.cls || 'modal', role: 'dialog' }, [h('input', { id: `in-${options.cls || 'modal'}` }), h('button', { class: 'last' }, 'b')])] : [])
    },
  })

  it('puts data-itk-layer on the root and sends Escape only to the confirmation (top) above a drawer', async () => {
    const drawerOpen = ref(false)
    const confirmOpen = ref(false)
    const dismissDrawer = vi.fn(() => { drawerOpen.value = false })
    const dismissConfirm = vi.fn(() => { confirmOpen.value = false })
    const Drawer1 = oldOverlay(drawerOpen, dismissDrawer, { cls: 'drawer' })
    const Confirm1 = oldOverlay(confirmOpen, dismissConfirm, { cls: 'modal', top: true })
    mounted = await mountRender(() => [h(Drawer1), h(Confirm1)])
    drawerOpen.value = true
    await nextTick(); await nextTick()
    confirmOpen.value = true
    await nextTick(); await nextTick()
    expect(document.querySelector('.drawer').hasAttribute('data-itk-layer')).toBe(true)
    expect(document.querySelector('.modal').hasAttribute('data-itk-layer')).toBe(true)
    pressEscape(document.body)
    expect(dismissConfirm).toHaveBeenCalledTimes(1)
    expect(dismissDrawer).not.toHaveBeenCalled()
    await nextTick(); await nextTick()
    pressEscape(document.body)
    expect(dismissDrawer).toHaveBeenCalledTimes(1)
  })

  it('an old overlay opened later closes first when nothing else tells them apart (the stack, not the DOM order)', async () => {
    const aOpen = ref(false)
    const bOpen = ref(false)
    const closeA = vi.fn(() => { aOpen.value = false })
    const closeB = vi.fn(() => { bOpen.value = false })
    const A = oldOverlay(aOpen, closeA, { cls: 'drawer' })
    const B = oldOverlay(bOpen, closeB, { cls: 'modal' })
    mounted = await mountRender(() => [h(A), h(B)])
    bOpen.value = true
    await nextTick(); await nextTick()
    aOpen.value = true
    await nextTick(); await nextTick()
    pressEscape(document.body)
    expect(closeA).toHaveBeenCalledTimes(1)
    expect(closeB).not.toHaveBeenCalled()
  })

  it('moves the focus in, keeps Tab inside and gives the focus back; Tab is not swallowed outside', async () => {
    // jsdom has no layout: offsetParent is always null, which the Tab trap reads as «hidden»
    const offsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return this.parentNode } })
    onTestFinished(() => Object.defineProperty(HTMLElement.prototype, 'offsetParent', offsetParent))
    const open = ref(false)
    const Old = oldOverlay(open, () => { open.value = false }, { initial: '#in-modal' })
    mounted = await mountRender(() => [h('button', { id: 'opener' }, 'Open'), h(Old)])
    const opener = document.querySelector('#opener')
    opener.focus()
    open.value = true
    await nextTick(); await nextTick()
    expect(document.activeElement?.id).toBe('in-modal')
    const last = document.querySelector('.last')
    last.focus()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    last.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(true) // from the last control the Tab wraps to the first
    expect(document.activeElement?.id).toBe('in-modal')
    open.value = false
    await nextTick(); await nextTick()
    expect(document.activeElement).toBe(opener)
  })

  it('locks the page on a phone while open and releases it after the last one closes', async () => {
    vp.phone = true
    const a = ref(false)
    const b = ref(false)
    const A = oldOverlay(a, () => {}, { cls: 'drawer' })
    const B = oldOverlay(b, () => {}, { cls: 'modal' })
    mounted = await mountRender(() => [h(A), h(B)])
    a.value = true
    await nextTick(); await nextTick()
    b.value = true
    await nextTick(); await nextTick()
    expect(document.body.classList.contains('ov-lock')).toBe(true)
    a.value = false
    await nextTick(); await nextTick()
    expect(document.body.classList.contains('ov-lock')).toBe(true)
    b.value = false
    await nextTick(); await nextTick()
    expect(document.body.classList.contains('ov-lock')).toBe(false)
  })
})

describe('hasOpenOverlay() and the selector', () => {
  it('sees a Select panel and ignores Tooltip and Toast', async () => {
    const selectRef = ref(null)
    mounted = await mountRender(() => h(Select, { ref: selectRef, options: ['a'] }))
    expect(hasOpenOverlay()).toBe(false)
    const decoy = document.createElement('div')
    decoy.className = 'p-tooltip'
    const toast = document.createElement('div')
    toast.className = 'p-toast'
    document.body.append(decoy, toast)
    expect(hasOpenOverlay()).toBe(false)
    selectRef.value.show()
    await settle()
    expect(hasOpenOverlay()).toBe(true)
  })

  it('a modeless layer (the editor sidebar) does not count as an open overlay but still closes on Escape; a modal layer next to it counts', async () => {
    const side = { open: ref(true) }
    const modal = { open: ref(false) }
    const closeSide = vi.fn(() => { side.open.value = false })
    const Side = makeLower('drawer', side, { modeless: true, onClose: closeSide, drawerProps: { position: 'left', modal: false, dismissable: false, blockScroll: false } })
    const Modal = makeLower('dialog', modal)
    mounted = await mountRender(() => [h(Side), h(Modal)])
    expect(document.querySelector('.p-drawer')).not.toBeNull()
    expect(hasOpenOverlay()).toBe(false) // without data-itk-modeless it would be true and switch off the Escape of the page editor
    modal.open.value = true
    await settle()
    expect(hasOpenOverlay()).toBe(true)
    pressEscape()
    await settle()
    expect(modal.open.value).toBe(false)
    expect(closeSide).not.toHaveBeenCalled()
    expect(hasOpenOverlay()).toBe(false)
    pressEscape()
    expect(closeSide).toHaveBeenCalledTimes(1)
  })

  it('OVERLAY_SELECTOR names every kind of the P8 list and the tooltip and toast are ignored', () => {
    for (const cls of ['.p-dialog-mask', '.p-drawer-mask', '.p-popover', '.p-menu-overlay', '.p-select-overlay', '.p-multiselect-overlay', '.p-datepicker-panel', '.p-autocomplete-overlay',
      '.p-colorpicker-panel', '[data-itk-layer]', '.scrim', '.pop', '.p-treeselect-overlay', '.p-cascadeselect-overlay', '.p-tieredmenu-overlay', '.p-contextmenu', '.p-confirmpopup']) {
      expect(OVERLAY_SELECTOR.split(', ')).toContain(cls)
    }
    expect(IGNORED_SELECTOR).toBe('.p-tooltip, .p-toast')
    expect(topCandidate()).toBeNull()
  })
})

describe('the scroll lock of stacked modal layers (PrimeVue has no counter)', () => {
  it('closing the upper of two modal layers keeps the page locked; closing the last one releases it', async () => {
    const a = { open: ref(true) }
    const b = { open: ref(false) }
    const A = makeLower('dialog', a)
    const B = makeLower('drawer', b)
    mounted = await mountRender(() => [h(A), h(B)])
    await settle()
    b.open.value = true
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true)
    b.open.value = false
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true) // the dialog is still open
    a.open.value = false
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
  })

  it('a layer whose component unmounted while open (v-if on a viewport change) neither keeps the lock nor shadows the next opening', async () => {
    const showDrawer = ref(true)
    const a = ref(true)
    const b = { open: ref(false) }
    const Own = defineComponent({
      setup() {
        const layer = useLayer({ close: () => { a.value = false }, scrollLock: true }) // the component stays, only its Drawer goes (AppLayout)
        return () => (showDrawer.value ? h(Drawer, { visible: a.value, 'onUpdate:visible': (v) => { a.value = v }, modal: true, closeOnEscape: false, blockScroll: true, ...layer.bind }, { default: () => h('p', 'menu') }) : null)
      },
    })
    const B = makeLower('dialog', b)
    mounted = await mountRender(() => [h(Own), h(B)])
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true)
    showDrawer.value = false // no `hide` event: the root is gone, the layer is still «open» in the registry
    await settle()
    b.open.value = true
    await settle()
    b.open.value = false
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
  })
})
