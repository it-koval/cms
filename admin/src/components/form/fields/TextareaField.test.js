// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, expect, it } from 'vitest'
import TextareaField from './TextareaField.vue'
import { mountField, resetOverlays, typeInto } from '../fieldTestKit.js'

let m, props, seen
async function mount(field, modelValue = '') {
  seen = []
  props = reactive({ field: { k: 'about', label: 'About', ...field }, path: 'about', modelValue, 'onUpdate:modelValue': (v) => { seen.push(v); props.modelValue = v } })
  m = await mountField(TextareaField, props)
  return m.root.querySelector('textarea')
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })

it('is a Textarea with the rows of the field, the text as typed (line breaks too) and the counter', async () => {
  const ta = await mount({ rows: 5, max: 20 }, 'ab')
  expect(ta.getAttribute('rows')).toBe('5')
  expect(ta.value).toBe('ab')
  expect(m.root.querySelector('.budget').textContent).toBe('2 / 20')
  await typeInto(ta, 'line1\nline2\n')
  expect(seen.at(-1)).toBe('line1\nline2\n')
  await typeInto(ta, '')
  expect(seen.at(-1)).toBe('')
  expect(m.root.querySelector('label[for=f_about]')).toBeTruthy()
})
it('three rows by default and an empty value for no value', async () => {
  const ta = await mount({}, undefined)
  expect(ta.getAttribute('rows')).toBe('3')
  expect(ta.value).toBe('')
})
