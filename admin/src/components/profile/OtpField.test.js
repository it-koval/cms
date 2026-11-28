// @vitest-environment jsdom
// SPEC 13.3 И17: the field of the code of the second factor. InputOtp, 6 cells, digits only: a paste of «123 456» and «123-456» fills every cell, the first cell asks the browser for
// `one-time-code`, Enter in any cell submits the form.
import { h, ref } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import OtpField from './OtpField.vue'
import { settle } from '@/components/form/fieldTestKit.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { t } from '@/i18n/index.js'

let m
afterEach(() => { m?.unmount(); m = null })

const paste = (target, text) => {
  const ev = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(ev, 'clipboardData', { value: { getData: () => text } })
  target.dispatchEvent(ev)
  return ev
}
const cells = (el) => [...el.querySelectorAll('input')]
const typeInto = (input, ch) => {
  input.value = ch
  input.dispatchEvent(Object.assign(new Event('input', { bubbles: true }), { inputType: 'insertText', data: ch }))
}

async function mine(extra = {}) {
  const model = ref('')
  const done = []
  const submitted = []
  m = await mountWithPrimeVue({
    render: () => h('form', { id: 'f', onSubmit: (e) => { e.preventDefault(); submitted.push(model.value) } }, [
      h(OtpField, { modelValue: model.value, 'onUpdate:modelValue': (v) => { model.value = v }, onComplete: (v) => done.push(v), ...extra }),
      h('button', { type: 'submit' }, 'Go'),
    ]),
  })
  await settle()
  return { model, done, submitted, el: m.root }
}

describe('OtpField', () => {
  it.each([
    ['123 456', '123456'],
    ['123-456', '123456'],
    ['123456', '123456'],
    [' 123 456\n', '123456'],
    ['G-123456', '123456'],
    ['1234567', '123456'], // too long: the first six
    ['12 3', '123'],
  ])('a paste of %j fills the cells with %s (also pasted into a middle cell)', async (text, expected) => {
    const f = await mine()
    paste(cells(f.el)[2], text)
    await settle()
    expect(f.model.value).toBe(expected)
    expect(cells(f.el).map((c) => c.value).join('')).toBe(expected)
    if (expected.length === 6) expect(f.done).toEqual(['123456'])
  })

  it('a paste without digits is swallowed and changes nothing', async () => {
    const f = await mine()
    const ev = paste(cells(f.el)[0], 'abc -')
    await settle()
    expect(ev.defaultPrevented).toBe(true)
    expect(f.model.value).toBe('')
  })

  it('a paste puts the focus on the first empty cell, or on the last one when the code is whole', async () => {
    const f = await mine()
    paste(cells(f.el)[0], '12 3')
    await settle()
    expect(document.activeElement).toBe(cells(f.el)[3])
    paste(cells(f.el)[0], '123-456')
    await settle()
    expect(document.activeElement).toBe(cells(f.el)[5])
  })

  it('the first cell asks for one-time-code, the others do not; every cell has a name, a label and the numeric keyboard', async () => {
    const f = await mine()
    const cs = cells(f.el)
    expect(cs).toHaveLength(6)
    expect(cs.map((c) => c.getAttribute('autocomplete'))).toEqual(['one-time-code', 'off', 'off', 'off', 'off', 'off'])
    expect(cs.map((c) => c.getAttribute('aria-label'))).toEqual([1, 2, 3, 4, 5, 6].map((n) => t('core.tf_otp_cell', { n, total: 6 })))
    expect(cs.map((c) => c.name)).toEqual(['code_1', 'code_2', 'code_3', 'code_4', 'code_5', 'code_6'])
    expect(cs.every((c) => c.getAttribute('inputmode') === 'numeric')).toBe(true)
  })

  it('typing a digit goes on to the next cell; a letter is blocked by keydown', async () => {
    const f = await mine()
    const cs = cells(f.el)
    cs[0].focus()
    typeInto(cs[0], '4')
    await settle()
    expect(f.model.value).toBe('4')
    expect(document.activeElement).toBe(cs[1])
    const letter = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
    cs[1].dispatchEvent(letter)
    expect(letter.defaultPrevented).toBe(true)
  })

  it('Enter in any cell is not swallowed, so the browser submits the form through its button', async () => {
    const f = await mine()
    for (const c of cells(f.el)) {
      const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      c.dispatchEvent(ev)
      expect(ev.defaultPrevented).toBe(false)
    }
    const form = f.el.querySelector('form')
    expect(cells(f.el).every((c) => c.form === form)).toBe(true)
    expect(form.querySelector('button[type=submit]')).toBeTruthy()
    paste(cells(f.el)[0], '123 456')
    await settle()
    form.requestSubmit() // jsdom does not run the implicit submission for a synthetic key: the path of the submit itself
    expect(f.submitted).toEqual(['123456'])
  })

  it('invalid marks every cell', async () => {
    const f = await mine({ invalid: true })
    expect(cells(f.el).every((c) => c.getAttribute('aria-invalid') === 'true')).toBe(true)
  })
})
