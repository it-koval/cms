// @vitest-environment jsdom
// П4 / И17: InputOtp length 6 integer-only: paste "123 456" and "123-456", autocomplete=one-time-code on the first cell, Enter submits the form.
import { afterEach, describe, expect, it } from 'vitest'
import { h, ref } from 'vue'
import InputOtp from 'primevue/inputotp'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import OtpField from './OtpField.vue'

let mounted
afterEach(() => { mounted?.unmount(); mounted = null; document.body.innerHTML = '' })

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

async function stock(initial = '') {
  const model = ref(initial)
  mounted = await mountProto({ render: () => h(InputOtp, { length: 6, integerOnly: true, modelValue: model.value, 'onUpdate:modelValue': (v) => { model.value = v }, autocomplete: 'one-time-code' }) })
  return { model, el: mounted.el }
}
async function mine(extra = {}) {
  const model = ref('')
  const done = []
  const submitted = []
  mounted = await mountProto({
    render: () => h('form', { id: 'f', onSubmit: (e) => { e.preventDefault(); submitted.push(model.value) } }, [
      h(OtpField, { modelValue: model.value, 'onUpdate:modelValue': (v) => { model.value = v }, onComplete: (v) => done.push(v), ...extra }),
      h('button', { type: 'submit' }, 'Go'),
    ]),
  })
  return { model, done, submitted, el: mounted.el }
}

describe('stock InputOtp 4.5.5 (what is NOT enough)', () => {
  it('renders 6 cells with inputmode numeric; autocomplete goes to the root <div>, not to the first cell', async () => {
    const { el } = await stock()
    expect(cells(el).length).toBe(6)
    expect(cells(el).every((c) => c.getAttribute('inputmode') === 'numeric')).toBe(true)
    expect(el.firstElementChild.getAttribute('autocomplete')).toBe('one-time-code')
    expect(cells(el).some((c) => c.hasAttribute('autocomplete'))).toBe(false)
  })

  it('pastes "123456" but silently DROPS "123 456" and "123-456"', async () => {
    const a = await stock()
    paste(cells(a.el)[0], '123456')
    await flushPromises()
    expect(a.model.value).toBe('123456')
    mounted.unmount()
    for (const text of ['123 456', '123-456', 'G-123456']) {
      const b = await stock()
      const ev = paste(cells(b.el)[0], text)
      await flushPromises()
      expect(ev.defaultPrevented).toBe(true)
      expect(b.model.value, JSON.stringify(text)).toBe('')
      mounted.unmount()
    }
    // worse: a leading space passes isNaN(' 12345') and puts a SPACE into the first cell and loses the last digit
    const c = await stock()
    paste(cells(c.el)[0], ' 123456')
    await flushPromises()
    expect(c.model.value).toBe(' 12345')
    mounted = null
  })

  it('cells have no accessible name of their own', async () => {
    const { el } = await stock()
    expect(cells(el).some((c) => c.hasAttribute('aria-label') || c.hasAttribute('aria-labelledby'))).toBe(false)
  })
})

describe('OtpField (stock InputOtp + slot cells + our paste handler)', () => {
  it.each([
    ['123 456', '123456'],
    ['123-456', '123456'],
    ['123456', '123456'],
    [' 123 456\n', '123456'],
    ['G-123456', '123456'],
    ['123.456', '123456'],
    ['1234567', '123456'], // too long: first six
    ['12 3', '123'],
  ])('paste %j fills the cells with %s', async (text, expected) => {
    const f = await mine()
    paste(cells(f.el)[2], text) // pasted into a middle cell on purpose
    await flushPromises()
    expect(f.model.value).toBe(expected)
    expect(cells(f.el).map((c) => c.value).join('')).toBe(expected)
    if (expected.length === 6) expect(f.done).toEqual(['123456'])
  })

  it('paste without digits is swallowed and changes nothing', async () => {
    const f = await mine()
    const ev = paste(cells(f.el)[0], 'abc -')
    await flushPromises()
    expect(ev.defaultPrevented).toBe(true)
    expect(f.model.value).toBe('')
  })

  it('paste moves focus to the first empty cell (or the last one when full)', async () => {
    const f = await mine()
    document.body.appendChild(f.el)
    paste(cells(f.el)[0], '12 3')
    await flushPromises()
    expect(document.activeElement).toBe(cells(f.el)[3])
    paste(cells(f.el)[0], '123-456')
    await flushPromises()
    expect(document.activeElement).toBe(cells(f.el)[5])
  })

  it('autocomplete=one-time-code on the first cell only; the others off', async () => {
    const f = await mine()
    expect(cells(f.el).map((c) => c.getAttribute('autocomplete'))).toEqual(['one-time-code', 'off', 'off', 'off', 'off', 'off'])
  })

  it('each cell has its own label, name and numeric keyboard', async () => {
    const f = await mine()
    const cs = cells(f.el)
    expect(cs.map((c) => c.getAttribute('aria-label'))).toEqual(['Digit 1 of 6', 'Digit 2 of 6', 'Digit 3 of 6', 'Digit 4 of 6', 'Digit 5 of 6', 'Digit 6 of 6'])
    expect(cs.map((c) => c.name)).toEqual(['code_1', 'code_2', 'code_3', 'code_4', 'code_5', 'code_6'])
    expect(cs.every((c) => c.getAttribute('inputmode') === 'numeric')).toBe(true)
  })

  it('typing digits moves to the next cell; a letter key is blocked by keydown', async () => {
    const f = await mine()
    document.body.appendChild(f.el)
    const cs = cells(f.el)
    cs[0].focus()
    typeInto(cs[0], '4')
    await flushPromises()
    expect(f.model.value).toBe('4')
    expect(document.activeElement).toBe(cs[1])
    const letter = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
    cs[1].dispatchEvent(letter)
    expect(letter.defaultPrevented).toBe(true)
    const digit = new KeyboardEvent('keydown', { key: '7', bubbles: true, cancelable: true })
    cs[1].dispatchEvent(digit)
    expect(digit.defaultPrevented).toBe(false)
  })

  it('Backspace in an empty cell moves back', async () => {
    const f = await mine()
    document.body.appendChild(f.el)
    const cs = cells(f.el)
    cs[3].focus()
    const ev = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })
    cs[3].dispatchEvent(ev)
    expect(document.activeElement).toBe(cs[2])
  })

  it('Enter in any cell is NOT prevented, so the browser submits the form through its submit button', async () => {
    const f = await mine()
    for (const c of cells(f.el)) {
      const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      c.dispatchEvent(ev)
      expect(ev.defaultPrevented).toBe(false)
    }
    // implicit submission needs a form owner with a submit button; jsdom does not run it for synthetic keys, so check the structure and the submit path
    const form = f.el.querySelector('form')
    expect(cells(f.el).every((c) => c.form === form)).toBe(true)
    expect(form.querySelector('button[type=submit]')).toBeTruthy()
    paste(cells(f.el)[0], '123 456')
    await flushPromises()
    form.requestSubmit()
    expect(f.submitted).toEqual(['123456'])
  })

  it('invalid is passed to every cell', async () => {
    const f = await mine({ invalid: true })
    expect(cells(f.el).every((c) => c.getAttribute('aria-invalid') === 'true')).toBe(true)
  })
})
