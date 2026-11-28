// @vitest-environment jsdom
// The number is InputText type="number", not InputNumber: the model follows EVERY keystroke, before blur (SPEC 4.5.2 №8, Т10 п. 1).
import { reactive } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import NumberField from './NumberField.vue'
import { mountField, resetOverlays, typeInto } from '../fieldTestKit.js'

let m, props
const seen = []
async function mount(modelValue = '') {
  seen.length = 0
  props = reactive({ field: { k: 'qty', label: 'Qty' }, path: 'qty', modelValue, 'onUpdate:modelValue': (v) => { seen.push(v); props.modelValue = v } })
  m = await mountField(NumberField, props)
  return m.root.querySelector('input')
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })

describe('the value that goes to the server', () => {
  it.each([
    ['', ''],
    ['0', 0],
    ['-3', -3],
    ['1.5', 1.5],
    ['0.123456789012', 0.123456789012], // 12 decimals survive
    ['1e3', 1000],
    ['007', 7],
  ])('typed «%s» sends %j', async (typed, expected) => {
    const input = await mount()
    await typeInto(input, typed)
    expect(seen).toEqual([expected])
    expect(Object.is(seen[0], expected)).toBe(true)
  })

  it('the model is updated on the input event, before blur and without Tab or Enter', async () => {
    const input = await mount()
    await typeInto(input, '4')
    expect(seen).toEqual([4])
    await typeInto(input, '42')
    expect(seen).toEqual([4, 42])
  })

  it('clearing a number sends an empty string, not 0 and not null', async () => {
    const input = await mount(5)
    expect(input.value).toBe('5')
    await typeInto(input, '')
    expect(seen).toEqual([''])
  })
})

describe('what it shows', () => {
  it('0 is shown as 0, an empty or missing value as an empty input', async () => {
    let input = await mount(0)
    expect(input.value).toBe('0')
    m.unmount()
    input = await mount('')
    expect(input.value).toBe('')
    m.unmount()
    input = await mount(undefined)
    expect(input.value).toBe('')
    m.unmount()
    input = await mount(null)
    expect(input.value).toBe('')
  })

  it('is a number input with a numeric keyboard, narrow, and not an InputNumber', async () => {
    const input = await mount(1)
    expect(input.getAttribute('type')).toBe('number')
    expect(input.getAttribute('inputmode')).toBe('numeric')
    expect(input.classList.contains('num-field')).toBe(true)
    expect(m.root.querySelector('.p-inputnumber')).toBeNull()
  })
})
