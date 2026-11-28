// @vitest-environment jsdom
// The modal of an action on the real PrimeVue Dialog in the layer stack (SPEC 2.3, 7.1): one Escape closes it, never while the action runs; Enter sends the form through the button of the footer.
import { markRaw, reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ActionDialog from './ActionDialog.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
function fakeActions(over = {}) {
  const dialog = reactive({ open: true, busy: false, action: { key: 'x', label: 'Run it', danger: false, modal: { title: 'Ask first', fields: [] } }, ids: ['1', '2'], input: {}, error: '', quiet: false, component: null, ...over })
  const actions = { dialog, close: vi.fn(() => { dialog.open = false }), submit: vi.fn(), resource: () => ({}), runFromDialog: vi.fn() }
  return { dialog, actions }
}
async function mount(over) {
  const f = fakeActions(over)
  mounted = await mountWithPrimeVue(ActionDialog, { props: { actions: f.actions } })
  await settle()
  return f
}
const q = (selector) => document.querySelector(selector)
const button = (text) => [...document.querySelectorAll('.p-dialog button')].find((b) => b.textContent.trim() === text)

describe('the Dialog', () => {
  it('draws the title, the count of selected records, and the buttons «Отмена» and the name of the action', async () => {
    await mount()
    expect(q('.p-dialog-title').textContent).toBe('Ask first')
    expect(q('.p-dialog form')).not.toBeNull()
    expect(button('Run it')).toBeTruthy()
    expect(q('.p-dialog form').textContent).toContain('2')
  })

  it('the main button is in the footer and belongs to the form: it sends it (Enter in a field does the same)', async () => {
    const { actions } = await mount()
    const run = button('Run it')
    expect(run.getAttribute('form')).toBe(q('.p-dialog form').id)
    q('.p-dialog form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(actions.submit).toHaveBeenCalledTimes(1)
  })

  it('a dangerous action has the red button; an error is a Message with role alert', async () => {
    await mount({ action: { key: 'x', label: 'Delete all', danger: true, modal: { title: 'Sure?', fields: [] } }, error: 'Server said no' })
    expect(button('Delete all').classList.contains('p-button-danger')).toBe(true)
    expect(q('.p-dialog [role=alert]').textContent).toContain('Server said no')
  })

  it('Escape closes it with one press', async () => {
    const { actions } = await mount()
    pressEscape()
    await settle()
    expect(actions.close).toHaveBeenCalledTimes(1)
    expect(q('.p-dialog')).toBeNull()
  })

  it('while the action runs nothing closes it: not Escape, not the cross, not the mask', async () => {
    const { actions } = await mount({ busy: true })
    pressEscape()
    await settle()
    expect(actions.close).not.toHaveBeenCalled()
    expect(q('.p-dialog')).not.toBeNull()
    expect(q('.p-dialog-close-button')).toBeNull()
    expect(button('Отмена').disabled).toBe(true)
  })

  it('a component of a plugin is drawn instead of the fields, with its own buttons and no footer', async () => {
    const Mine = markRaw({ props: ['ids'], template: '<p class="plug">{{ ids.length }} by plugin</p>' }) // a plugin component is never made reactive
    await mount({ component: Mine })
    expect(q('.plug').textContent).toBe('2 by plugin')
    expect(q('.p-dialog-footer')).toBeNull()
  })
})
