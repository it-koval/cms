// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, expect, it } from 'vitest'
import Address from './AddressField.vue'
import { mountField, resetOverlays, settle, typeInto } from '@/components/form/fieldTestKit.js'
import { setLanguages } from '@/utils/locales.js'
let m
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
const langs = () => setLanguages({ main: 'ru', list: [{ code: 'ru' }, { code: 'en' }] })
it.each(['url', 'slug'])('links the translated %s address error, help and fixed prefix to the focused control', async (mode) => {
  langs()
  const props = reactive({ field: { label: 'Address', help: 'Use Latin letters' }, path: 'url', locale: 'en', mode, error: 'Enter the address' })
  m = await mountField(Address, props)
  const control = m.root.querySelector('input'); control.focus()
  expect(document.activeElement).toBe(control)
  expect(control.getAttribute('aria-invalid')).toBe('true')
  // the help, the error and, new with the group, the prefix (it is read as a part of the field)
  const ids = control.getAttribute('aria-describedby').split(' ')
  expect(ids).toEqual(['adr-url_h', 'adr-url_e', 'adr-url-pre'])
  expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual(['Use Latin letters', 'Enter the address', mode === 'slug' ? '/en/' : '/en'])
  props.error = ''; await settle()
  expect(control.hasAttribute('aria-invalid')).toBe(false)
  expect(control.getAttribute('aria-describedby')).toBe('adr-url_h adr-url-pre')
})
it('keeps the prefix in front of the input and the value rules of the two modes', async () => {
  langs()
  const seen = []
  const props = reactive({ field: { label: 'Address' }, path: 'url', locale: 'en', mode: 'url', modelValue: '/en/ring', 'onUpdate:modelValue': (v) => seen.push(v) })
  m = await mountField(Address, props)
  const input = m.root.querySelector('input')
  expect(input.value).toBe('/ring') // the prefix is not in the input
  expect(m.root.querySelector('.p-inputgroupaddon').textContent).toBe('/en')
  await typeInto(input, 'custom')
  expect(seen.at(-1)).toBe('/en/custom')
  await typeInto(input, '')
  expect(seen.at(-1)).toBe('') // never the bare «/en»
  await typeInto(input, '/')
  expect(seen.at(-1)).toBe('')
})
it('a slug has no prefix inside the stored value', async () => {
  langs()
  const seen = []
  m = await mountField(Address, reactive({ field: { label: 'Address' }, path: 'slug', locale: 'en', mode: 'slug', modelValue: 'ring', 'onUpdate:modelValue': (v) => seen.push(v) }))
  const input = m.root.querySelector('input')
  expect(input.value).toBe('ring')
  await typeInto(input, 'ring-2')
  expect(seen.at(-1)).toBe('ring-2')
})
