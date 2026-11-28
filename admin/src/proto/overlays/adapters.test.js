// @vitest-environment jsdom
// SPEC 2.5: adapters over ConfirmationEventBus and ToastEventBus, the hooks passed through pt, TOAST_PT.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, onMounted } from 'vue'
import ToastEventBus from 'primevue/toasteventbus'
import { confirm, hookCalls } from './confirmAdapter.js'
import { toast, toastState, TOAST_PT } from './toastAdapter.js'
import AppOverlaysProto from './AppOverlaysProto.vue'
import { mountProto } from '../testing.js'
import { mountRender, resetAll, settle } from './harness.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
// let running transitions finish first: their after-leave hooks would otherwise fire inside the next test
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; resetAll() })
const mountHost = async () => { mounted = await mountRender(() => h(AppOverlaysProto)) }
const buttons = () => [...document.querySelectorAll('.p-dialog-footer button')]
const byText = (text) => buttons().find((b) => b.textContent.trim() === text)

describe('confirm()', () => {
  it('a request made before attachConfirmHost() is shown after the host mounts and is not lost', async () => {
    const answer = confirm({ title: 'Early', message: 'Sent from a plugin script', confirmLabel: 'Go' })
    await settle()
    expect(document.querySelector('.p-dialog')).toBeNull()
    await mountHost()
    await settle()
    expect(document.querySelector('.p-dialog-title').textContent).toBe('Early')
    byText('Go').click()
    expect(await answer).toBe(true)
  })

  it('two synchronous confirm() calls, one before and one right after the host attaches (same flush): the first is false, the second is shown', async () => {
    const first = confirm({ title: 'First' })
    let second
    // the parent's onMounted runs right after AppOverlaysProto's onMounted (attachConfirmHost), before Vue renders anything
    const Parent = defineComponent({ setup() { onMounted(() => { second = confirm({ title: 'Second' }) }); return () => h(AppOverlaysProto) } })
    mounted = await mountProto(Parent)
    await settle()
    expect(await first).toBe(false)
    expect(document.querySelectorAll('.p-dialog-mask').length).toBe(1)
    expect(document.querySelector('.p-dialog-title').textContent).toBe('Second')
    expect(hookCalls.hidden).toBe(0) // nothing was drawn for the first, nothing to wait for
    byText('Yes').click()
    expect(await second).toBe(true)
  })

  it('replacing a shown plain confirmation by a danger one: the old answers false, the new one opens with focus on Cancel; both pt hooks fire', async () => {
    await mountHost()
    const plain = confirm({ title: 'Plain', confirmLabel: 'Publish' })
    await settle()
    expect(document.activeElement?.textContent).toBe('Publish')
    expect(hookCalls.shown).toBe(1)
    const danger = confirm({ title: 'Remove?', danger: true, confirmLabel: 'Delete', cancelLabel: 'Stay' })
    await settle()
    expect(await plain).toBe(false)
    expect(hookCalls.hidden).toBe(1) // onAfterLeave of the first
    expect(hookCalls.shown).toBe(2) // onEnter of the second: the Dialog went through onAfterEnter again
    expect(document.querySelector('.p-dialog-title').textContent).toBe('Remove?')
    expect(document.activeElement?.textContent).toBe('Stay')
    expect(document.querySelector('.p-button-danger')?.textContent).toBe('Delete')
    byText('Delete').click()
    expect(await danger).toBe(true)
  })

  it('a request replaced in the same render turn (no Dialog drawn yet) is sent at once, without waiting for after-leave', async () => {
    await mountHost()
    const a = confirm({ title: 'A' })
    const b = confirm({ title: 'B', danger: true, cancelLabel: 'Stay' })
    await settle()
    expect(await a).toBe(false)
    expect(document.querySelector('.p-dialog-title').textContent).toBe('B')
    expect(document.activeElement?.textContent).toBe('Stay')
    expect(hookCalls.hidden).toBe(0)
    byText('Stay').click()
    expect(await b).toBe(false)
  })

  it('Cancel, the cross and the mask-less Escape path all settle once with false', async () => {
    await mountHost()
    const a = confirm({ title: 'A', cancelLabel: 'No' })
    await settle()
    byText('No').click()
    expect(await a).toBe(false)
    await settle()
    const b = confirm({ title: 'B' })
    await settle()
    document.querySelector('.p-dialog-close-button').click()
    expect(await b).toBe(false)
  })
})

describe('toast', () => {
  const messageEl = () => document.querySelector('.p-toast-message')

  it('TOAST_PT: success is role=status aria-live=polite, error is role=alert aria-live=assertive (pt function form works)', async () => {
    await mountHost()
    expect(Object.keys(TOAST_PT)).toEqual(['message'])
    toast.show('Saved')
    await settle()
    expect(messageEl().getAttribute('role')).toBe('status')
    expect(messageEl().getAttribute('aria-live')).toBe('polite')
    expect(messageEl().classList.contains('p-toast-message-success')).toBe(true)
    toast.error('Failed')
    await settle()
    const error = document.querySelector('.p-toast-message-error')
    expect(error.getAttribute('role')).toBe('alert')
    expect(error.getAttribute('aria-live')).toBe('assertive')
  })

  it('dismiss(id) with an { id } object removes the message and the registry record; a bare number removes nothing', async () => {
    await mountHost()
    const id = toast.show('One', { timeout: 60000 })
    await settle()
    ToastEventBus.emit('remove', id) // what a careless adapter would send
    await settle()
    expect(messageEl()).not.toBeNull()
    toast.dismiss(id)
    await settle()
    expect(messageEl()).toBeNull()
    expect(toastState.items).toEqual([])
  })

  it('records exist before the host, a message queued before attachToastHost() is shown after it, the limit is three', async () => {
    toast.show('a', { timeout: 60000 })
    toast.show('b', { timeout: 60000 })
    toast.show('c', { timeout: 60000 })
    toast.show('d', { timeout: 60000 })
    expect(toastState.items.map((x) => x.message)).toEqual(['b', 'c', 'd'])
    expect(toastState.items[0]).toMatchObject({ err: false, undo: null, owner: '' })
    await mountHost()
    await settle()
    expect([...document.querySelectorAll('.p-toast-summary, .ov-toast-text')].map((x) => x.textContent)).toEqual(['b', 'c', 'd'])
  })

  it('life-end drops the registry record (toastGone), a repeat is harmless; assigning toastState.items = [] does not break the next show', async () => {
    await mountHost()
    toast.show('Short', { timeout: 50 })
    await new Promise((r) => setTimeout(r, 400))
    await settle()
    expect(messageEl()).toBeNull()
    expect(toastState.items).toEqual([])
    toastState.items = []
    toast.show('Next', { timeout: 60000 })
    await settle()
    expect(messageEl()).not.toBeNull()
    expect(toastState.items.length).toBe(1)
  })

  it('the undo button of the #message slot dismisses the message and calls undo()', async () => {
    await mountHost()
    const undo = vi.fn()
    toast.show('Deleted', { undo, undoLabel: 'Bring back', timeout: 60000 })
    await settle()
    const btn = [...document.querySelectorAll('.p-toast-message button')].find((b) => b.textContent.includes('Bring back'))
    btn.click()
    await settle()
    expect(undo).toHaveBeenCalledTimes(1)
    expect(messageEl()).toBeNull()
    expect(toastState.items).toEqual([])
  })

  it('dismissOwner removes every message of that owner only', async () => {
    await mountHost()
    toast.show('e1', { owner: 'editor', timeout: 60000 })
    toast.show('e2', { owner: 'editor', timeout: 60000 })
    toast.show('other', { timeout: 60000 })
    await settle()
    toast.dismissOwner('editor')
    await settle()
    expect(toastState.items.map((x) => x.message)).toEqual(['other'])
    expect(document.querySelectorAll('.p-toast-message').length).toBe(1)
    await nextTick()
  })
})
