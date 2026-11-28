// @vitest-environment jsdom
// SPEC 2.5: toasts over ToastEventBus; the host is AppOverlays (mountRender mounts it, as App.vue does). Real PrimeVue Toast.
import { afterEach, describe, expect, it, vi } from 'vitest'
import ToastEventBus from 'primevue/toasteventbus'
import { attachToastHost, detachToastHost, dismiss, dismissOwner, TOAST_PT, toast, toastGone, toastState, useToast } from './useToast.js'
import { t } from '@/i18n/index.js'
import { mountRender, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
const mountHost = async () => { mounted = await mountRender(() => []) }
const messageEl = () => document.querySelector('.p-toast-message')
const texts = () => [...document.querySelectorAll('.itk-toast-text')].map((x) => x.textContent)

describe('the registry and the bus (no host)', () => {
  /** What the bus gets, with a host attached by hand. */
  const spyBus = () => {
    const seen = []
    const handler = (message) => seen.push(message)
    ToastEventBus.on('add', handler)
    return { seen, stop: () => ToastEventBus.off('add', handler) }
  }

  it('useToast() is the same object as toast; show() returns the id and keeps a record of the old shape', () => {
    expect(useToast()).toBe(toast)
    const id = toast.show('Saved')
    expect(typeof id).toBe('number')
    expect(toastState.items).toEqual([{ id, message: 'Saved', err: false, undo: null, undoLabel: t('ui.toast_undo'), owner: '' }])
  })

  it('the messages sent to the bus: success and error, the terms (3800, undo 7000, error 6000, own timeout), undo and owner', () => {
    attachToastHost()
    const bus = spyBus()
    const undo = vi.fn()
    const a = toast.show('plain')
    const b = toast.show('with undo', { undo, undoLabel: 'back', owner: 'editor' })
    const c = toast.error('failed')
    const d = toast.show('own', { timeout: 1234 })
    const e = toast.error('own error', { timeout: 99 })
    bus.stop()
    expect(bus.seen.map((m) => m.id)).toEqual([a, b, c, d, e]) // every message went to the bus
    expect(toastState.items.map((x) => x.message)).toEqual(['failed', 'own', 'own error']) // the limit of three: a and b left when d and e came
    expect(bus.seen[2]).toMatchObject({ severity: 'error', summary: 'failed', life: 6000, closable: true })
    expect(bus.seen[3]).toMatchObject({ severity: 'success', life: 1234 })
    expect(bus.seen[4]).toMatchObject({ severity: 'error', life: 99 })
    expect(bus.seen[1]).toMatchObject({ severity: 'success', summary: 'with undo', undo, undoLabel: 'back', owner: 'editor' })
  })

  it('life 3800 for a plain message and 7000 with undo; the undo label defaults to ui.toast_undo', () => {
    attachToastHost()
    const bus = spyBus()
    const undo = vi.fn()
    toast.show('plain')
    toast.show('undoable', { undo, owner: 'editor' })
    bus.stop()
    expect(bus.seen[0].life).toBe(3800)
    expect(bus.seen[1]).toMatchObject({ life: 7000, undo, undoLabel: t('ui.toast_undo'), owner: 'editor' })
  })

  it('dismiss(id) sends an object { id } to the bus (a bare number removes nothing) and drops the record', () => {
    const removed = []
    const handler = (payload) => removed.push(payload)
    ToastEventBus.on('remove', handler)
    const id = toast.show('One')
    dismiss(id)
    ToastEventBus.off('remove', handler)
    expect(removed).toEqual([{ id }])
    expect(toastState.items).toEqual([])
  })

  it('dismissOwner removes every message of that owner and only those', () => {
    toast.show('e1', { owner: 'editor' })
    toast.show('e2', { owner: 'editor' })
    toast.show('other')
    dismissOwner('editor')
    expect(toastState.items.map((x) => x.message)).toEqual(['other'])
  })

  it('the queue: records exist before the host, a message waits for attachToastHost(), after detachToastHost() new ones wait again', () => {
    const bus = (() => { const seen = []; const h = (m) => seen.push(m.summary); ToastEventBus.on('add', h); return { seen, stop: () => ToastEventBus.off('add', h) } })()
    toast.show('a')
    toast.show('b')
    expect(bus.seen).toEqual([])
    expect(toastState.items).toHaveLength(2)
    attachToastHost()
    expect(bus.seen).toEqual(['a', 'b'])
    toast.show('c')
    expect(bus.seen).toEqual(['a', 'b', 'c'])
    detachToastHost()
    toast.show('d')
    expect(bus.seen).toEqual(['a', 'b', 'c'])
    attachToastHost()
    bus.stop()
    expect(bus.seen).toEqual(['a', 'b', 'c', 'd'])
  })

  it('a queued message that was dismissed before the host came is never sent; the limit of three holds in the queue', () => {
    const seen = []
    const h = (m) => seen.push(m.summary)
    ToastEventBus.on('add', h)
    const gone = toast.show('gone')
    toast.show('b')
    toast.show('c')
    toast.show('d') // pushes `gone` out
    expect(toastState.items.map((x) => x.message)).toEqual(['b', 'c', 'd'])
    expect(toastState.items.some((x) => x.id === gone)).toBe(false)
    attachToastHost()
    ToastEventBus.off('add', h)
    expect(seen).toEqual(['b', 'c', 'd'])
  })

  it('toastGone() drops the record, a repeat is harmless, and the registry may be replaced by a test (toastState.items = [])', () => {
    const id = toast.show('x')
    toastGone(id)
    toastGone(id)
    expect(toastState.items).toEqual([])
    toastState.items = []
    toast.show('after reassign')
    expect(toastState.items).toHaveLength(1)
  })
})

describe('on screen (the host AppOverlays)', () => {
  it('TOAST_PT: success is role=status aria-live=polite, error is role=alert aria-live=assertive', async () => {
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

  it('shows an icon, the text and, with undo, a button; no undo button without undo', async () => {
    await mountHost()
    toast.show('Plain', { timeout: 60000 })
    await settle()
    expect(messageEl().querySelector('i.ic.pi.pi-check')).not.toBeNull()
    expect(messageEl().querySelectorAll('.itk-toast-text + button')).toHaveLength(0)
    toast.error('Broken', { timeout: 60000 })
    await settle()
    expect(document.querySelector('.p-toast-message-error i.ic.pi.pi-exclamation-circle')).not.toBeNull()
  })

  it('the limit of three: a fourth message drops the oldest from the screen and the registry', async () => {
    await mountHost()
    for (const m of ['a', 'b', 'c', 'd']) toast.show(m, { timeout: 60000 })
    await settle()
    expect(texts()).toEqual(['b', 'c', 'd'])
    expect(toastState.items.map((x) => x.message)).toEqual(['b', 'c', 'd'])
  })

  it('records exist before the host and a message queued before attach is shown after it', async () => {
    toast.show('a', { timeout: 60000 })
    toast.show('b', { timeout: 60000 })
    toast.show('c', { timeout: 60000 })
    expect(toastState.items.map((x) => x.message)).toEqual(['a', 'b', 'c'])
    await mountHost()
    await settle()
    expect(texts()).toEqual(['a', 'b', 'c'])
  })

  it('dismiss(id) removes the message from the screen; a bare number sent to the bus removes nothing', async () => {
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

  it('dismissOwner removes every message of that owner from the screen only', async () => {
    await mountHost()
    toast.show('e1', { owner: 'editor', timeout: 60000 })
    toast.show('e2', { owner: 'editor', timeout: 60000 })
    toast.show('other', { timeout: 60000 })
    await settle()
    toast.dismissOwner('editor')
    await settle()
    expect(toastState.items.map((x) => x.message)).toEqual(['other'])
    expect(texts()).toEqual(['other'])
  })

  it('the undo button dismisses the message and calls undo() once', async () => {
    await mountHost()
    const undo = vi.fn()
    toast.show('Deleted', { undo, undoLabel: 'Bring back', timeout: 60000 })
    await settle()
    const button = [...document.querySelectorAll('.p-toast-message button')].find((b) => b.textContent.includes('Bring back'))
    button.click()
    await settle()
    expect(undo).toHaveBeenCalledTimes(1)
    expect(messageEl()).toBeNull()
    expect(toastState.items).toEqual([])
  })

  it('@life-end drops the record (toastGone) and the message leaves the screen; the next message after toastState.items = [] works', async () => {
    await mountHost()
    toast.show('Short', { timeout: 50 })
    await new Promise((resolve) => setTimeout(resolve, 400))
    await settle()
    expect(messageEl()).toBeNull()
    expect(toastState.items).toEqual([])
    toastState.items = []
    toast.show('Next', { timeout: 60000 })
    await settle()
    expect(messageEl()).not.toBeNull()
    expect(toastState.items).toHaveLength(1)
  })

  it('@close (the cross of the message) drops the record', async () => {
    await mountHost()
    toast.show('Closable', { timeout: 60000 })
    await settle()
    document.querySelector('.p-toast-close-button').click()
    await settle()
    expect(messageEl()).toBeNull()
    expect(toastState.items).toEqual([])
  })
})
