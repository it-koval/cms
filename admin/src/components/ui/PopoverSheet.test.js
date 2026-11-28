// @vitest-environment jsdom
// PopoverSheet (SPEC 4.4.3 I5, 7.2): class and style of the consumer land on the root of the overlay in both branches, `initial` focuses the target, focus returns.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { vp } from '@/utils/viewport.js'
import { makeLower, makePopoverTrigger, mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

const content = () => [h('input', { id: 'pf', value: 'x' }), h('button', { id: 'publish', 'data-initial': '', type: 'button' }, 'Publish')]

async function open({ phone = false, touch = false, initial = '[data-initial]' } = {}) {
  vp.phone = phone
  vp.touch = touch
  const refs = {}
  const Trigger = makePopoverTrigger(refs, { initial, content })
  mounted = await mountRender(() => [h(Trigger)])
  const anchor = document.querySelector('#anchor')
  anchor.focus()
  anchor.click()
  await settle()
  return { anchor, refs }
}

describe.each([
  ['phone (vp.phone)', { phone: true }, '.p-drawer-bottom .p-drawer'],
  ['desktop', {}, '.p-popover'],
  ['touch tablet (vp.touch, not phone) gets the anchored Popover', { touch: true }, '.p-popover'],
])('%s', (name, flags, rootSelector) => {
  it('class and style of the consumer are on the root of the overlay', async () => {
    await open(flags)
    const root = document.querySelector(rootSelector)
    expect(root).not.toBeNull()
    expect(root.classList.contains('pop-demo')).toBe(true)
    expect(root.style.width).toBe('200px')
    expect(root.hasAttribute('data-itk-layer')).toBe(true)
    expect(document.querySelector('.p-popover') !== null).toBe(!flags.phone)
    if (flags.phone) expect(root.classList.contains('itk-sheet')).toBe(true)
  })

  it('prop initial focuses the target (data-initial), Escape closes it, focus returns to the anchor', async () => {
    const { anchor } = await open(flags)
    expect(document.activeElement?.id).toBe('publish')
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(document.querySelector(rootSelector)).toBeNull()
    expect(document.activeElement).toBe(anchor)
  })

  it('a second click on the anchor toggles it closed', async () => {
    const { anchor } = await open(flags)
    anchor.click()
    await settle()
    expect(document.querySelector(rootSelector)).toBeNull()
  })
})

it('touch rule: initial on a filled text field falls back to the first non-text control', async () => {
  await open({ phone: true, initial: '#pf' })
  expect(document.activeElement?.id).not.toBe('pf')
  expect(document.activeElement?.tagName).toBe('BUTTON')
})

it('a PopoverSheet over a Drawer: Escape closes the sheet first, the Drawer stays', async () => {
  vp.phone = true
  const state = { open: ref(true) }
  const refs = {}
  const Trigger = makePopoverTrigger(refs, { initial: '[data-initial]', content })
  const Lower = makeLower('drawer', state, { content: () => [h(Trigger)] })
  mounted = await mountRender(() => [h(Lower)])
  document.querySelector('#anchor').click()
  await settle()
  pressEscape()
  await settle()
  expect(document.querySelector('.itk-sheet')).toBeNull()
  expect(state.open.value).toBe(true)
})

it('desktop: a click on another field closes the popover and leaves the focus there; Escape still returns it to the anchor', async () => {
  const { anchor } = await open({})
  const field = document.createElement('input')
  document.body.appendChild(field)
  field.focus()
  field.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  field.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await settle()
  expect(document.querySelector('.p-popover')).toBeNull()
  expect(document.activeElement).toBe(field)
  anchor.focus()
  anchor.click()
  await settle()
  pressEscape()
  await settle()
  expect(document.activeElement).toBe(anchor)
})
