// @vitest-environment jsdom
// SPEC 7.1, "Tests": the scenarios of the old overlaySafety.test.js on the real PrimeVue Dialog, Drawer, Popover and ConfirmDialog (no stubs), through confirm() and the host AppOverlays
// (mountRender mounts it before the component, as App.vue does).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { confirm } from './useConfirm.js'
import { makeLower, makePopoverTrigger, mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'

let mounted
// let running transitions finish first: their after-leave hooks would otherwise fire inside the next test
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

describe.each(['dialog', 'drawer'])('lower layer = %s', (kind) => {
  it('Escape closes only the top confirmation and preserves the lower editor', async () => {
    const state = { open: ref(true) }
    const Lower = makeLower(kind, state)
    mounted = await mountRender(() => [h(Lower)])
    const answer = confirm({ title: 'Remove?', danger: true })
    await settle()
    const underlying = vi.fn()
    const underlyingCapture = vi.fn()
    document.addEventListener('keydown', underlying) // what the PrimeVue listeners are: bubbling listeners on document
    document.addEventListener('keydown', underlyingCapture, true) // and a capture listener added later than the coordinator (the old test)
    const event = pressEscape()
    document.removeEventListener('keydown', underlying)
    document.removeEventListener('keydown', underlyingCapture, true)
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(underlying).not.toHaveBeenCalled()
    expect(underlyingCapture).not.toHaveBeenCalled()
    expect(await answer).toBe(false)
    expect(state.open.value).toBe(true)
    expect(document.querySelector('#name').value).toBe('unsaved name')
    expect(document.querySelector('[role=alertdialog]')).toBeNull()
  })

  it('Escape closes the popover above the layer and restores focus to its anchor', async () => {
    const state = { open: ref(true) }
    const refs = {}
    const Trigger = makePopoverTrigger(refs)
    const Lower = makeLower(kind, state, { content: () => [h('input', { id: 'name', value: 'Keep my draft' }), h(Trigger)] })
    mounted = await mountRender(() => [h(Lower)])
    const anchor = document.querySelector('#anchor')
    anchor.focus()
    anchor.click()
    await settle()
    expect(document.querySelector('.p-popover')).not.toBeNull()
    pressEscape()
    await settle()
    expect(document.querySelector('.p-popover')).toBeNull()
    expect(state.open.value).toBe(true)
    expect(document.activeElement).toBe(anchor)
    expect(document.querySelector('#name').value).toBe('Keep my draft')
  })
})

it('opens a destructive confirmation with the cancel action focused (defaultFocus reject)', async () => {
  mounted = await mountRender(() => [])
  confirm({ title: 'Remove?', danger: true, cancelLabel: 'Stay', confirmLabel: 'Delete' })
  await settle()
  expect(document.activeElement?.textContent).toBe('Stay')
})

it('a plain confirmation focuses the confirm action', async () => {
  mounted = await mountRender(() => [])
  confirm({ title: 'Publish?', cancelLabel: 'Stay', confirmLabel: 'Publish' })
  await settle()
  expect(document.activeElement?.textContent).toBe('Publish')
})

it('order confirmation > popover > drawer: two Escapes close two layers, the drawer stays', async () => {
  const state = { open: ref(true) }
  const refs = {}
  const Trigger = makePopoverTrigger(refs)
  const Lower = makeLower('drawer', state, { content: () => [h(Trigger)] })
  mounted = await mountRender(() => [h(Lower)])
  const anchor = document.querySelector('#anchor')
  anchor.focus()
  anchor.click()
  await settle()
  const answer = confirm({ title: 'Remove?', danger: true })
  await settle()
  pressEscape()
  await settle()
  expect(await answer).toBe(false)
  expect(document.querySelector('.p-popover')).not.toBeNull()
  expect(state.open.value).toBe(true)
  pressEscape()
  await settle()
  expect(document.querySelector('.p-popover')).toBeNull()
  expect(state.open.value).toBe(true)
  pressEscape()
  await settle()
  expect(state.open.value).toBe(false)
})

it('AppOverlays mounted before the Drawer, confirm() opened from the Drawer: the confirmation is earlier in DOM yet on top', async () => {
  const state = { open: ref(true) }
  const Lower = makeLower('drawer', state)
  mounted = await mountRender(() => [h(Lower)])
  confirm({ title: 'Remove?' })
  await settle()
  const mask = document.querySelector('.p-dialog-mask')
  const drawerMask = document.querySelector('.p-drawer-mask')
  expect(mask.compareDocumentPosition(drawerMask) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy() // confirmation first in DOM
  expect(parseInt(mask.style.zIndex, 10)).toBeGreaterThan(parseInt(drawerMask.style.zIndex, 10))
  pressEscape()
  await settle()
  expect(document.querySelector('.p-dialog-mask')).toBeNull()
  expect(state.open.value).toBe(true)
  expect(document.querySelector('.p-drawer-mask')).not.toBeNull()
})
