// @vitest-environment jsdom
// SPEC 13.3 I20: the editor sidebar as Drawer position=left :modal=false :dismissable=false. Plus scroll lock (7.3) and class/style on the roots (7.2).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import { hasOpenOverlay, useLayer } from './overlayStack.js'
import { makeLower, appWith } from './fixtures.js'
import { mountRender, pressEscape, resetAll, settle } from './harness.js'
import { defineComponent } from 'vue'

vi.setConfig({ testTimeout: 30000 })

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; resetAll() })

const links = () => [
  h('a', { href: '#/pages', id: 'l1' }, 'Outline'),
  h('a', { href: '#/pages/2', id: 'l2', 'aria-current': 'page' }, 'Library'),
]

async function openSidebar(extra = {}) {
  const state = { open: ref(false) }
  const closed = vi.fn()
  const Sidebar = makeLower('drawer', state, {
    initial: '[aria-current=page]',
    modeless: true,
    onClose: closed,
    drawerProps: { position: 'left', modal: false, dismissable: false, blockScroll: false, ...extra },
    content: links,
  })
  mounted = await mountRender(appWith(() => [h('button', { id: 'toggle' }, 'Panel'), h('main', { id: 'preview' }, 'Preview area'), h(Sidebar)]))
  document.querySelector('#toggle').focus()
  state.open.value = true
  await settle()
  return { state, closed }
}

describe('I20: Drawer position=left :modal=false :dismissable=false', () => {
  it('renders a pointer-events:none mask wrapper (no .p-overlay-mask) and a role=complementary panel; a click outside does not close it', async () => {
    const { state } = await openSidebar()
    const mask = document.querySelector('.p-drawer-mask')
    expect(mask.classList.contains('p-drawer-left')).toBe(true)
    expect(mask.classList.contains('p-overlay-mask')).toBe(false)
    expect(mask.style.pointerEvents).toBe('none')
    const panel = mask.querySelector('.p-drawer')
    expect(panel.getAttribute('role')).toBe('complementary')
    expect(panel.hasAttribute('aria-modal')).toBe(false)
    document.querySelector('#preview').click()
    document.body.click()
    document.querySelector('#toggle').click()
    await settle()
    expect(state.open.value).toBe(true)
    expect(document.querySelector('.p-drawer')).not.toBeNull()
  })

  it('does not lock page scroll (blockScroll false) and the page keeps working', async () => {
    await openSidebar()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
  })

  it('initial focus: the current page link; Escape closes it through the coordinator; focus returns to the opener', async () => {
    const { state, closed } = await openSidebar()
    expect(document.activeElement?.id).toBe('l2')
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(closed).toHaveBeenCalledTimes(1)
    expect(state.open.value).toBe(false)
    expect(document.querySelector('.p-drawer')).toBeNull()
    expect(document.activeElement?.id).toBe('toggle')
  })

  it('Escape pressed with the focus in the preview area (outside the panel) still closes it', async () => {
    const { state } = await openSidebar()
    const preview = document.querySelector('#preview')
    preview.setAttribute('tabindex', '0')
    preview.focus()
    pressEscape(preview)
    await settle()
    expect(state.open.value).toBe(false)
  })

  it('a Dialog over the open sidebar closes first; the sidebar stays', async () => {
    const dlg = ref(false)
    const state = { open: ref(true) }
    const Sidebar = makeLower('drawer', state, { modeless: true, drawerProps: { position: 'left', modal: false, dismissable: false, blockScroll: false }, content: links })
    const Dlg = defineComponent({ setup() { const layer = useLayer({ close: () => { dlg.value = false }, restoreFocus: false }); return () => h(Dialog, { visible: dlg.value, header: 'D', modal: true, closeOnEscape: false, ...layer.bind }, () => 'x') } })
    mounted = await mountRender(() => [h(Sidebar), h(Dlg)])
    dlg.value = true
    await settle()
    pressEscape()
    await settle()
    expect(dlg.value).toBe(false)
    expect(state.open.value).toBe(true)
  })

  it('hasOpenOverlay() ignores the modeless sidebar (the editor global Escape must keep working) but sees a Dialog over it', async () => {
    const dlg = ref(false)
    const state = { open: ref(true) }
    const Sidebar = makeLower('drawer', state, { modeless: true, drawerProps: { position: 'left', modal: false, dismissable: false, blockScroll: false }, content: links })
    mounted = await mountRender(() => [h(Sidebar), h(Dialog, { visible: dlg.value, header: 'D', modal: true }, () => 'x')])
    await settle()
    expect(document.querySelector('.p-drawer-mask')).not.toBeNull()
    expect(hasOpenOverlay()).toBe(false)
    dlg.value = true
    await settle()
    expect(hasOpenOverlay()).toBe(true)
  })

  it('without the modeless flag the open sidebar would switch the editor Escape off (the finding)', async () => {
    const state = { open: ref(true) }
    const Sidebar = makeLower('drawer', state, { drawerProps: { position: 'left', modal: false, dismissable: false, blockScroll: false }, content: links })
    mounted = await mountRender(() => [h(Sidebar)])
    await settle()
    expect(hasOpenOverlay()).toBe(true)
  })
})

describe('scroll lock (SPEC 7.3)', () => {
  it('modal Dialog and Drawer lock body scroll; the lock stays until the last layer closes', async () => {
    const a = { open: ref(true) }
    const b = { open: ref(false) }
    const A = makeLower('dialog', a)
    const B = makeLower('drawer', b)
    mounted = await mountRender(() => [h(A), h(B)])
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true)
    b.open.value = true
    await settle()
    b.open.value = false
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true) // the Dialog still holds it
    a.open.value = false
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
  })

  it('ConfirmDialog (blockScroll true) over a Drawer with block-scroll: unlocked only after both close', async () => {
    const { confirm } = await import('./confirmAdapter.js')
    const state = { open: ref(true) }
    const Lower = makeLower('drawer', state)
    mounted = await mountRender(appWith(() => [h(Lower)]))
    confirm({ title: 'T' })
    await settle()
    pressEscape()
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true)
    pressEscape()
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
  })
})

describe('negative control: PrimeVue alone', () => {
  it('two stacked modal layers: closing the upper one releases the scroll lock of both (no counter in blockBodyScroll)', async () => {
    const dlg = ref(true)
    const drw = ref(false)
    mounted = await mountRender(() => [h(Dialog, { visible: dlg.value, header: 'D', modal: true }, () => 'x'), h(Drawer, { visible: drw.value, blockScroll: true }, () => 'x')])
    await settle()
    drw.value = true
    await settle()
    drw.value = false
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false) // although the Dialog is still open
    expect(document.querySelector('.p-dialog')).not.toBeNull()
  })
})

describe('class and style of the consumer on the roots of Dialog and Drawer (SPEC 7.2: itk-dialog-full, fp-dialog, itk-sheet)', () => {
  it('Dialog: class and style go to .p-dialog (the inner root), not to the mask', async () => {
    mounted = await mountRender(() => h(Dialog, { visible: true, header: 'D', class: 'itk-dialog-full', style: { width: '520px' }, 'data-x': '1' }, () => 'x'))
    const root = document.querySelector('.p-dialog')
    expect(root.classList.contains('itk-dialog-full')).toBe(true)
    expect(root.style.width).toBe('520px')
    expect(root.getAttribute('data-x')).toBe('1')
    expect(document.querySelector('.p-dialog-mask').classList.contains('itk-dialog-full')).toBe(false)
  })

  it('Drawer: class, style and aria-label go to .p-drawer; the position class is on the mask', async () => {
    mounted = await mountRender(() => h(Drawer, { visible: true, position: 'right', class: 'rail', style: { width: 'min(440px,100vw)' }, 'aria-label': 'History' }, () => 'x'))
    const root = document.querySelector('.p-drawer')
    expect(root.classList.contains('rail')).toBe(true)
    expect(root.style.width.replace(/\s/g, '')).toBe('min(440px,100vw)')
    expect(root.getAttribute('aria-label')).toBe('History')
    expect(document.querySelector('.p-drawer-mask').classList.contains('p-drawer-right')).toBe(true)
  })
})
