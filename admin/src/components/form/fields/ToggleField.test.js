// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import ToggleField from './ToggleField.vue'
import { mountField, resetOverlays, settle } from '../fieldTestKit.js'

let m, props, spy
async function mount(modelValue) {
  spy = vi.fn()
  props = reactive({ field: { k: 'on', label: 'Show it' }, path: 'on', modelValue, 'onUpdate:modelValue': (v) => { spy(v); props.modelValue = v } })
  m = await mountField(ToggleField, props)
  return m.root.querySelector('input[role=switch]')
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })

it('is a switch that tells its state, and sends a boolean on a click', async () => {
  const sw = await mount(false)
  expect(sw.getAttribute('aria-checked')).toBe('false')
  sw.click(); await settle()
  expect(spy).toHaveBeenCalledWith(true)
  expect(sw.getAttribute('aria-checked')).toBe('true')
  sw.click(); await settle()
  expect(spy).toHaveBeenLastCalledWith(false)
  expect(typeof spy.mock.lastCall[0]).toBe('boolean')
})
it('a click on the text switches it, through the label for', async () => {
  const sw = await mount(false)
  const label = m.root.querySelector('label[for=f_on]')
  expect(label.textContent).toBe('Show it')
  label.click(); await settle()
  expect(spy).toHaveBeenCalledWith(true)
  expect(sw.getAttribute('aria-checked')).toBe('true')
})
it('shows a stored truthy value as on and anything else as off, without sending anything', async () => {
  for (const [stored, on] of [[true, 'true'], [1, 'true'], [false, 'false'], [0, 'false'], [undefined, 'false'], [null, 'false'], ['', 'false']]) {
    const sw = await mount(stored)
    expect(sw.getAttribute('aria-checked'), JSON.stringify(stored)).toBe(on)
    expect(spy).not.toHaveBeenCalled()
    m.unmount()
  }
})
it('the switch is in the label row of the field and the revert mark does not steal it', async () => {
  await mount(true)
  expect(m.root.querySelector('.lbl input[role=switch]')).toBeTruthy()
  expect(m.root.querySelector('.lbl .p-toggleswitch')).toBeTruthy()
})
