// @vitest-environment jsdom
// ActionMenu draft (SPEC 4.4.3, I11) in both branches: Menu popup from 768 px over a Drawer; a bottom Drawer with an inline Menu on a phone.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { vp } from '@/utils/viewport.js'
import ActionMenu from './ActionMenu.vue'
import { makeLower, appWith } from './fixtures.js'
import { mountRender, pressEscape, resetAll, settle } from './harness.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; resetAll() })

async function open(phone) {
  vp.phone = phone
  const state = { open: ref(true) }
  const menu = ref(null)
  const command = vi.fn()
  const shown = vi.fn()
  const hidden = vi.fn()
  const model = [{ label: 'Rename', command }, { separator: true }, { label: 'Delete', class: 'itk-danger', command: vi.fn() }]
  const Lower = makeLower('drawer', state, {
    content: () => [
      h('button', { id: 'more', onClick: (e) => menu.value.toggle(e) }, 'More'),
      h(ActionMenu, { ref: menu, model, label: 'Actions', onShow: shown, onHide: hidden }),
    ],
  })
  mounted = await mountRender(appWith(() => [h(Lower)]))
  const trigger = document.querySelector('#more')
  trigger.focus()
  trigger.click()
  await settle()
  return { state, trigger, command, shown, hidden, menu }
}

describe('from 768 px: Menu popup above the Drawer', () => {
  it('opens with the list focused, Escape closes only the menu (the coordinator, not the Menu itself) and focus returns to the trigger', async () => {
    const t = await open(false)
    expect(document.querySelector('.p-menu-overlay')).not.toBeNull()
    expect(document.querySelector('.p-drawer-bottom')).toBeNull()
    expect(document.activeElement?.classList.contains('p-menu-list')).toBe(true) // initial: the list, focused before `show` by Menu and kept
    expect(t.shown).toHaveBeenCalledTimes(1)
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(document.querySelector('.p-menu-overlay')).toBeNull()
    expect(t.hidden).toHaveBeenCalledTimes(1)
    expect(t.state.open.value).toBe(true)
    expect(document.activeElement).toBe(t.trigger)
    pressEscape()
    await settle()
    expect(t.state.open.value).toBe(false)
  })

  it('choosing an item calls its command, closes the menu and returns focus to the trigger', async () => {
    const t = await open(false)
    document.querySelector('.p-menu-item-link').click()
    await settle()
    expect(t.command).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.p-menu-overlay')).toBeNull()
    expect(document.activeElement).toBe(t.trigger)
    expect(t.state.open.value).toBe(true)
  })

  it('the menu has an accessible name and role=menu items; arrows move the focus inside the list', async () => {
    await open(false)
    const list = document.querySelector('.p-menu-list')
    expect(list.getAttribute('role')).toBe('menu')
    expect(list.getAttribute('aria-label')).toBe('Actions')
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }))
    await settle()
    expect(list.getAttribute('aria-activedescendant')).toBeTruthy()
  })
})

describe('on a phone: bottom Drawer with an inline Menu', () => {
  it('shows a sheet (not a popup); Escape closes the sheet, the Drawer below stays, focus returns to the trigger', async () => {
    const t = await open(true)
    expect(document.querySelector('.p-menu-overlay')).toBeNull()
    const sheet = document.querySelector('.p-drawer-bottom .p-drawer.itk-sheet') // position class on the mask, our class on the drawer root
    expect(sheet).not.toBeNull()
    expect(sheet.hasAttribute('data-itk-layer')).toBe(true)
    expect(sheet.querySelector('.p-menu')).not.toBeNull() // the inline Menu
    expect(document.activeElement?.classList.contains('p-menu-list')).toBe(true)
    expect(t.shown).toHaveBeenCalledTimes(1)
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(document.querySelector('.p-drawer-bottom')).toBeNull()
    expect(t.hidden).toHaveBeenCalledTimes(1)
    expect(t.state.open.value).toBe(true)
    expect(document.activeElement).toBe(t.trigger)
  })

  it('choosing an item calls its command and closes the sheet (the inline Menu does not close itself), focus returns', async () => {
    const t = await open(true)
    document.querySelector('.p-drawer-bottom .p-menu-item-link').click()
    await settle()
    expect(t.command).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.p-drawer-bottom')).toBeNull()
    expect(document.activeElement).toBe(t.trigger)
  })

  it('hide() from outside closes the real outer layer', async () => {
    const t = await open(true)
    t.menu.value.hide()
    await settle()
    expect(document.querySelector('.p-drawer-bottom')).toBeNull()
  })

  it('toggle() twice opens and closes the sheet', async () => {
    const t = await open(true)
    t.trigger.click()
    await settle()
    expect(document.querySelector('.p-drawer-bottom')).toBeNull()
  })
})
