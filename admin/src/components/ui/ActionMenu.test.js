// @vitest-environment jsdom
// ActionMenu (SPEC 4.4.3, I11) in both branches: Menu popup from 768 px over a Drawer; a bottom Drawer with an inline Menu on a phone.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { vp } from '@/utils/viewport.js'
import ActionMenu from './ActionMenu.vue'
import { makeLower, mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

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
  mounted = await mountRender(() => [h(Lower)])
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

describe('focus after a click outside', () => {
  it('desktop: a click on another field closes the menu and leaves the focus on that field, not on the trigger', async () => {
    const t = await open(false)
    const field = document.createElement('input')
    document.body.appendChild(field)
    field.focus()
    field.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    field.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await settle()
    expect(document.querySelector('.p-menu-overlay')).toBeNull()
    expect(t.hidden).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(field)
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

describe.each([['desktop', false], ['phone', true]])('items of the model, %s', (name, phone) => {
  const mountMenu = async (model) => {
    vp.phone = phone
    const menu = ref(null)
    mounted = await mountRender(() => [h('button', { id: 'more', onClick: (e) => menu.value.toggle(e) }, 'More'), h(ActionMenu, { ref: menu, model, label: 'Actions' })])
    const trigger = document.querySelector('#more')
    trigger.focus()
    trigger.click()
    await settle()
    return trigger
  }

  it('draws the Icon by name in the itemicon slot, the danger class on the row and a separator', async () => {
    await mountMenu([{ label: 'Copy', icon: 'copy', command: vi.fn() }, { separator: true }, { label: 'Remove', icon: 'trash', class: 'itk-danger', command: vi.fn() }])
    const rows = [...document.querySelectorAll('.p-menu-item')]
    expect(rows).toHaveLength(2)
    expect(rows[0].querySelector('i.ic.pi.pi-copy')).not.toBeNull()
    expect(rows[1].classList.contains('itk-danger')).toBe(true)
    expect(rows[1].querySelector('i.ic.pi.pi-trash')).not.toBeNull()
    expect(document.querySelector('.p-menu-separator')).not.toBeNull()
  })

  it('a disabled item does not run its command and does not close the menu', async () => {
    const command = vi.fn()
    await mountMenu([{ label: 'Locked', disabled: true, command }, { label: 'Open', command: vi.fn() }])
    document.querySelector('.p-menu-item.p-disabled .p-menu-item-link').click()
    await settle()
    expect(command).not.toHaveBeenCalled()
    expect(document.querySelector('.p-menu-item')).not.toBeNull()
  })

  it('an item without a command (a link item) is still drawn and the menu stays valid', async () => {
    await mountMenu([{ label: 'Plain' }, { label: 'Go', command: vi.fn() }])
    expect([...document.querySelectorAll('.p-menu-item-label')].map((n) => n.textContent)).toEqual(['Plain', 'Go'])
  })
})

describe('the phone turns wider and back', () => {
  it('an open sheet does not reopen by itself when the phone branch mounts again', async () => {
    await open(true)
    expect(document.querySelector('.p-drawer-bottom .p-drawer.itk-action-sheet')).not.toBeNull()
    vp.phone = false
    await settle()
    expect(document.querySelector('.p-drawer-bottom')).toBeNull()
    vp.phone = true
    await settle()
    expect(document.querySelector('.p-drawer-bottom')).toBeNull()
  })
})
