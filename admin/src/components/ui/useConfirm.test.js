// @vitest-environment jsdom
// SPEC 2.5: confirm() as a Promise over ConfirmationEventBus; the host is AppOverlays (mountRender mounts it, as App.vue does). Real PrimeVue ConfirmDialog.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, onMounted } from 'vue'
import * as adapter from './useConfirm.js'
import { confirm, useConfirm } from './useConfirm.js'
import { t } from '@/i18n/index.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })

let mounted
// let running transitions finish first: their after-leave hooks would otherwise fire inside the next test
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
const mountHost = async () => { mounted = await mountRender(() => []) }
const buttons = () => [...document.querySelectorAll('.p-dialog-footer button')]
const byText = (text) => buttons().find((b) => b.textContent.trim() === text)
const title = () => document.querySelector('.p-dialog-title')?.textContent

describe('the contract', () => {
  it('useConfirm() returns the function itself and the answer is a Promise of a boolean', async () => {
    expect(useConfirm()).toBe(confirm)
    await mountHost()
    const answer = confirm({ title: 'Remove?', message: 'It cannot be undone', confirmLabel: 'Remove', cancelLabel: 'Keep' })
    expect(answer).toBeInstanceOf(Promise)
    await settle()
    expect(title()).toBe('Remove?')
    expect(document.querySelector('.p-confirmdialog-message').textContent).toBe('It cannot be undone')
    expect(buttons().map((b) => b.textContent.trim())).toEqual(['Keep', 'Remove'])
    byText('Remove').click()
    expect(await answer).toBe(true)
  })

  it('without labels the buttons say «Yes» and «Cancel» in the interface language', async () => {
    await mountHost()
    const answer = confirm({ title: 'Publish?' })
    await settle()
    expect(buttons().map((b) => b.textContent.trim())).toEqual([t('ui.cancel'), t('ui.yes')])
    byText(t('ui.cancel')).click()
    expect(await answer).toBe(false)
  })

  it('a danger confirmation paints the confirm button as danger; a plain one does not', async () => {
    await mountHost()
    const answer = confirm({ title: 'Remove?', danger: true, confirmLabel: 'Delete' })
    await settle()
    expect(document.querySelector('.p-button-danger')?.textContent.trim()).toBe('Delete')
    byText('Delete').click()
    expect(await answer).toBe(true)
  })
})

describe('focus and Escape', () => {
  it('danger: the focus is on «Cancel»; a plain confirmation focuses the confirm button', async () => {
    await mountHost()
    const danger = confirm({ title: 'Remove?', danger: true, cancelLabel: 'Stay', confirmLabel: 'Delete' })
    await settle()
    expect(document.activeElement?.textContent.trim()).toBe('Stay')
    byText('Stay').click()
    expect(await danger).toBe(false)
    await settle()
    const plain = confirm({ title: 'Publish?', cancelLabel: 'Stay', confirmLabel: 'Publish' })
    await settle()
    expect(document.activeElement?.textContent.trim()).toBe('Publish')
    byText('Publish').click()
    expect(await plain).toBe(true)
  })

  it('Escape answers false once and closes the dialog; the key does not reach PrimeVue\'s own listener (closeOnEscape is false)', async () => {
    await mountHost()
    const answer = confirm({ title: 'Remove?', danger: true })
    await settle()
    const bubbling = vi.fn()
    document.addEventListener('keydown', bubbling)
    const event = pressEscape()
    document.removeEventListener('keydown', bubbling)
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(bubbling).not.toHaveBeenCalled()
    expect(await answer).toBe(false)
    expect(document.querySelector('.p-dialog-mask')).toBeNull()
  })

  it('Cancel, the cross and Escape each settle once with false', async () => {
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
    await settle()
    const c = confirm({ title: 'C' })
    await settle()
    pressEscape()
    expect(await c).toBe(false)
  })
})

describe('replacing and waiting', () => {
  it('a new confirm() settles the older shown one with false and shows itself', async () => {
    await mountHost()
    const first = confirm({ title: 'First' })
    await settle()
    const second = confirm({ title: 'Second', confirmLabel: 'Go' })
    await settle()
    expect(await first).toBe(false)
    expect(document.querySelectorAll('.p-dialog-mask')).toHaveLength(1)
    expect(title()).toBe('Second')
    byText('Go').click()
    expect(await second).toBe(true)
  })

  it('replacing a shown plain confirmation by a danger one: the old answers false, the new one opens with the focus on «Cancel»', async () => {
    await mountHost()
    const plain = confirm({ title: 'Plain', confirmLabel: 'Publish' })
    await settle()
    expect(document.activeElement?.textContent.trim()).toBe('Publish')
    const danger = confirm({ title: 'Remove?', danger: true, confirmLabel: 'Delete', cancelLabel: 'Stay' })
    await settle()
    expect(await plain).toBe(false)
    expect(title()).toBe('Remove?')
    expect(document.activeElement?.textContent.trim()).toBe('Stay') // the Dialog went through onAfterEnter again
    expect(document.querySelector('.p-button-danger')?.textContent.trim()).toBe('Delete')
    byText('Delete').click()
    expect(await danger).toBe(true)
  })

  it('a request replaced in the same render turn (no Dialog drawn yet) is sent at once, without waiting for after-leave', async () => {
    await mountHost()
    const hidden = vi.spyOn(adapter, 'confirmHidden')
    const a = confirm({ title: 'A' })
    const b = confirm({ title: 'B', danger: true, cancelLabel: 'Stay' })
    await settle()
    expect(await a).toBe(false)
    expect(title()).toBe('B')
    expect(document.activeElement?.textContent.trim()).toBe('Stay')
    expect(hidden).not.toHaveBeenCalled() // nothing was drawn for A, so nothing hid
    byText('Stay').click()
    expect(await b).toBe(false)
    hidden.mockRestore()
  })

  it('a request made before the host exists is shown after the host mounts and is not lost', async () => {
    const answer = confirm({ title: 'Early', message: 'Sent from a plugin script', confirmLabel: 'Go' })
    await settle()
    expect(document.querySelector('.p-dialog')).toBeNull()
    await mountHost()
    await settle()
    expect(title()).toBe('Early')
    byText('Go').click()
    expect(await answer).toBe(true)
  })

  it('two synchronous calls before the host exists: the first is false, the second is shown', async () => {
    const first = confirm({ title: 'First' })
    const second = confirm({ title: 'Second' })
    expect(await first).toBe(false)
    await mountHost()
    await settle()
    expect(title()).toBe('Second')
    byText(t('ui.yes')).click()
    expect(await second).toBe(true)
  })

  it('two synchronous calls right after the host attaches (same flush, before the first render): the first is false, the second is shown, no wait for after-leave', async () => {
    const first = confirm({ title: 'First' })
    let second
    // the parent's onMounted runs right after the host's onMounted (attachConfirmHost), before Vue renders anything
    const Parent = defineComponent({ setup() { onMounted(() => { second = confirm({ title: 'Second' }) }); return () => h('div') } })
    const hidden = vi.spyOn(adapter, 'confirmHidden')
    mounted = await mountWithPrimeVue(Parent, { overlays: true })
    await settle()
    expect(await first).toBe(false)
    expect(document.querySelectorAll('.p-dialog-mask')).toHaveLength(1)
    expect(title()).toBe('Second')
    expect(hidden).not.toHaveBeenCalled()
    byText(t('ui.yes')).click()
    expect(await second).toBe(true)
    hidden.mockRestore()
  })

  it('unmounting the host answers a shown confirmation with false (nobody is left to answer it)', async () => {
    await mountHost()
    const answer = confirm({ title: 'Orphan' })
    await settle()
    mounted.unmount()
    mounted = null
    expect(await answer).toBe(false)
  })
})
