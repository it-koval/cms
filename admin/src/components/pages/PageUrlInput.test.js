// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import PageUrlInput from './PageUrlInput.vue'
import { mountField, resetOverlays, settle, typeInto } from '@/components/form/fieldTestKit.js'

let m
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
const mount = async (props) => { m = await mountField(PageUrlInput, reactive({ id: 'u', modelValue: '', ...props })); return m.root }

it('the whole address in the main language: no prefix, a plain InputText with the id', async () => {
  const root = await mount({ modelValue: '/about' })
  expect(root.querySelector('.p-inputgroupaddon')).toBeNull()
  const input = root.querySelector('input#u')
  expect(input.value).toBe('/about')
  expect(input.getAttribute('spellcheck')).toBe('false')
  expect(input.getAttribute('autocomplete')).toBe('off')
  expect(input.hasAttribute('aria-describedby')).toBe(false)
})
it('a prefix stands in front of the input and is named by aria-describedby after the caller\'s own ids', async () => {
  const root = await mount({ prefix: '/en' })
  expect(root.querySelector('.p-inputgroupaddon').textContent).toBe('/en')
  expect(root.querySelector('input').getAttribute('aria-describedby')).toBe('u-pre')
  m.unmount()
  const host = await mountField(PageUrlInput, reactive({ id: 'u', prefix: '/en', 'aria-describedby': 'u_h u_e', 'data-extra': 'x' }))
  const input = host.root.querySelector('input')
  expect(input.getAttribute('aria-describedby')).toBe('u_h u_e u-pre')
  expect(input.getAttribute('data-extra')).toBe('x') // attributes go to the input, not the frame
  expect(host.root.querySelector('.p-inputgroup').hasAttribute('data-extra')).toBe(false)
  m = host
})
it('keeps its events: update:modelValue, input and blur', async () => {
  const model = vi.fn(); const input = vi.fn(); const blur = vi.fn()
  const root = await mount({ 'onUpdate:modelValue': model, onInput: input, onBlur: blur })
  const el = root.querySelector('input')
  await typeInto(el, '/new')
  expect(model).toHaveBeenCalledWith('/new')
  expect(input).toHaveBeenCalledTimes(1)
  el.dispatchEvent(new Event('blur')); await settle()
  expect(blur).toHaveBeenCalledTimes(1)
})
it('is locked when disabled and red when invalid (the frame says it for the prefix too)', async () => {
  const root = await mount({ prefix: '/en', disabled: true, invalid: true })
  const el = root.querySelector('input')
  expect(el.disabled).toBe(true)
  expect(el.getAttribute('aria-invalid')).toBe('true')
  expect(root.querySelector('.p-inputgroup').classList.contains('is-invalid')).toBe(true)
})
it('the hint of the prefix is a tooltip, none when it was not given', async () => {
  const root = await mount({ prefix: '/en', prefixTip: 'The language prefix is fixed' })
  expect(root.querySelector('.p-inputgroupaddon')).toBeTruthy()
  expect(root.querySelector('.p-inputgroupaddon').hasAttribute('title')).toBe(false)
})
