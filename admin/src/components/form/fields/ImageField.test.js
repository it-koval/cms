// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import ImageField from './ImageField.vue'
import { mountField, pickOption, resetOverlays, settle, typeInto } from '../fieldTestKit.js'
import { t } from '@/i18n/index.js'

const pick = vi.hoisted(() => ({ emit: null }))
vi.mock('../MediaPickerDialog.vue', () => ({ default: { props: ['open'], emits: ['pick', 'update:open'], setup(_, { emit }) { pick.emit = emit; return () => null } } }))
let m, props, spy
async function mount(modelValue) {
  spy = vi.fn()
  props = reactive({ field: { k: 'photo', label: 'Photo' }, path: 'photo', modelValue, 'onUpdate:modelValue': (v) => { spy(v); props.modelValue = v } })
  m = await mountField(ImageField, props)
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
const crop = () => m.root.querySelector('span[role=combobox]')

it('shows the picture, the alt text and a frame select; the alt travels with the picture', async () => {
  await mount({ src: '/uploads/a.jpg', alt: 'A cat', crop: '4:3' })
  expect(m.root.querySelector('.ph img')).toBeTruthy()
  expect(m.root.querySelector('input[type=text]').value).toBe('A cat')
  expect(crop().textContent.trim()).toBe(t('forms.image_crop', { ratio: '4:3' }))
  await typeInto(m.root.querySelector('input[type=text]'), 'A black cat')
  expect(spy).toHaveBeenLastCalledWith({ src: '/uploads/a.jpg', alt: 'A black cat', crop: '4:3' })
})
it('the frame select is off without a picture and says «as is» for no frame', async () => {
  await mount(undefined)
  expect(crop().getAttribute('aria-disabled')).toBe('true')
  expect(crop().textContent.trim()).toBe(t('forms.image_crop_none'))
  expect(m.root.querySelector('.ph-none').textContent).toBe(t('forms.image_none'))
})
it('the button is «Выбрать» while there is no photo and «Заменить» once there is one (P3)', async () => {
  await mount(undefined)
  const label = () => [...m.root.querySelectorAll('button')].map((b) => b.textContent.trim())
  expect(label()).toContain(t('forms.image_choose'))
  expect(label()).not.toContain(t('forms.image_replace'))
  props.modelValue = { src: '/uploads/a.jpg', alt: '' }; await settle()
  expect(label()).toContain(t('forms.image_replace'))
})
it('picking a frame sets crop, picking «as is» removes the key, the same frame again sends nothing', async () => {
  await mount({ src: '/uploads/a.jpg', alt: 'x' })
  await pickOption(crop(), t('forms.image_crop', { ratio: '16:9' }))
  expect(spy).toHaveBeenLastCalledWith({ src: '/uploads/a.jpg', alt: 'x', crop: '16:9' })
  await pickOption(crop(), t('forms.image_crop', { ratio: '16:9' }))
  expect(spy).toHaveBeenCalledTimes(1)
  await pickOption(crop(), t('forms.image_crop_none'))
  expect(spy).toHaveBeenLastCalledWith({ src: '/uploads/a.jpg', alt: 'x' })
  expect('crop' in spy.mock.lastCall[0]).toBe(false)
})
it('a replaced photo drops the old crop and keeps the alt text', async () => {
  await mount({ src: '/uploads/a.jpg', alt: 'My alt', crop: '1:1' })
  const replace = [...m.root.querySelectorAll('button')].find((b) => b.textContent.includes(t('forms.image_replace')))
  replace.click(); await settle()
  pick.emit('pick', { src: '/uploads/b.jpg', alt: 'library alt', name: 'b.jpg' })
  await settle()
  expect(spy).toHaveBeenLastCalledWith({ src: '/uploads/b.jpg', alt: 'My alt' })
})
it('a photo with no alt takes the alt of the library', async () => {
  await mount({ src: '', alt: '' })
  pick.emit('pick', { src: '/uploads/b.jpg', alt: 'library alt', name: 'b.jpg' })
  await settle()
  expect(spy).toHaveBeenLastCalledWith({ src: '/uploads/b.jpg', alt: 'library alt' })
})
it('the replace button, the alt input and the frame select carry the error and the help; the first control takes the focus of the form', async () => {
  await mount({ src: '/uploads/a.jpg', alt: '' })
  props.error = 'Need a photo'; props.field = { ...props.field, help: 'Hint' }
  await settle()
  for (const el of [m.root.querySelector('input[type=text]'), crop(), [...m.root.querySelectorAll('button')].find((b) => b.textContent.includes(t('forms.image_replace')))]) {
    expect(el.getAttribute('aria-describedby')).toBe('f_photo_h f_photo_e')
  }
  expect(m.root.querySelector('[data-focus-target]').tagName).toBe('INPUT')
})
