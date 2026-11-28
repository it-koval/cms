// @vitest-environment jsdom
// Select of PrimeVue behind a field: the values go as strings (a native <select> sent strings), the option '' shows its own label (variant A, SPEC 13.6 П4),
// and a pick of the same option again changes nothing (Select announces it as a change).
import { reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SelectField from './SelectField.vue'
import { mountField, optionEls, pickOption, resetOverlays, settle } from '../fieldTestKit.js'

let m, props, spy
async function mount(opts, modelValue, extra = {}) {
  spy = vi.fn()
  props = reactive({ field: { k: 'kind', label: 'Kind', opts, ...extra }, path: 'kind', modelValue, 'onUpdate:modelValue': (v) => { spy(v); props.modelValue = v } })
  m = await mountField(SelectField, props)
  return m.root.querySelector('span[role=combobox]')
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })

describe('values', () => {
  it('shows the label of the chosen value, opens by a click, takes the option by its value', async () => {
    const combo = await mount([['a', 'Alpha'], ['b', 'Beta']], 'a')
    expect(combo.textContent.trim()).toBe('Alpha')
    await pickOption(combo, 'Beta')
    expect(spy).toHaveBeenCalledWith('b')
    expect(combo.textContent.trim()).toBe('Beta')
  })
  it('the value goes as a string even when the options carry numbers (as a native select sent it), and a stored number is found among them', async () => {
    const combo = await mount([[1, 'One'], [2, 'Two']], 2)
    expect(combo.textContent.trim()).toBe('Two')
    await pickOption(combo, 'One')
    expect(spy).toHaveBeenCalledWith('1')
  })
  it('the option with the value «» shows its own label, also when the model comes back to «»', async () => {
    const combo = await mount([['', 'Not chosen'], ['a', 'Alpha']], '')
    expect(combo.textContent.trim()).toBe('Not chosen')
    await pickOption(combo, 'Alpha')
    expect(combo.textContent.trim()).toBe('Alpha')
    await pickOption(combo, 'Not chosen')
    expect(spy).toHaveBeenLastCalledWith('')
    expect(combo.textContent.trim()).toBe('Not chosen')
  })
  it('an open list marks the chosen option, the «» one included', async () => {
    const combo = await mount([['', 'Not chosen'], ['a', 'Alpha']], 'a')
    combo.click(); await settle()
    const [none, alpha] = optionEls()
    expect(alpha.getAttribute('aria-selected')).toBe('true')
    expect(none.getAttribute('aria-selected')).toBe('false')
  })
  it('a value that is not among the options (or no value) shows an empty select and sends nothing by itself', async () => {
    const combo = await mount([['a', 'Alpha']], 'zzz')
    expect(combo.textContent.trim()).toBe('')
    expect(spy).not.toHaveBeenCalled()
    m.unmount()
    const none = await mount([['a', 'Alpha']], undefined)
    expect(none.textContent.trim()).toBe('')
  })
})

describe('events', () => {
  it('picking the same option again sends nothing', async () => {
    const combo = await mount([['a', 'Alpha'], ['b', 'Beta']], 'a')
    await pickOption(combo, 'Alpha')
    expect(spy).not.toHaveBeenCalled()
    await pickOption(combo, 'Beta')
    await pickOption(combo, 'Beta')
    expect(spy).toHaveBeenCalledTimes(1)
  })
  it('a long list gets a search field, a short one does not; a disabled field is locked', async () => {
    const many = Array.from({ length: 12 }, (_, i) => [String(i), `Option ${i}`])
    const combo = await mount(many, '1')
    combo.click(); await settle()
    expect(document.body.querySelector('.p-select-filter')).toBeTruthy()
    m.unmount(); await resetOverlays()
    const few = await mount([['a', 'Alpha']], 'a')
    few.click(); await settle()
    expect(document.body.querySelector('.p-select-filter')).toBeNull()
    m.unmount()
    const locked = await mount([['a', 'Alpha']], 'a', { disabled: true })
    expect(locked.getAttribute('aria-disabled')).toBe('true')
  })
})
