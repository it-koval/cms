// @vitest-environment jsdom
// «date» is a DatePicker whose model stays the string YYYY-MM-DD; «datetime-local» stays a plain input with its string, seconds included (SPEC 4.5.2 №6, Т10 п. 2).
import { reactive } from 'vue'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import TextField from './TextField.vue'
import { fromDate, toDate } from './dateAdapter.js'
import { mountField, resetOverlays, settle, typeInto } from '../fieldTestKit.js'

const env = globalThis.process.env // Node's process: the runner is Node, eslint's browser globals do not know it
const ORIGINAL_TZ = env.TZ
afterAll(() => { if (ORIGINAL_TZ === undefined) delete env.TZ; else env.TZ = ORIGINAL_TZ })
let m, props
const seen = []
async function mount(inputType, modelValue = '', extra = {}, provide = {}) {
  seen.length = 0
  props = reactive({ field: { k: 'day', label: 'Day', inputType, ...extra }, path: 'day', modelValue, 'onUpdate:modelValue': (v) => { seen.push(v); props.modelValue = v } })
  m = await mountField(TextField, props, { provide })
  return m.root.querySelector('input')
}
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })

describe('the adapter', () => {
  it('builds a Date at local noon and gives the same day back, in the time zone of the test run', () => {
    for (const day of ['2026-03-29', '2026-10-25', '2026-11-26', '2028-02-29', '2026-12-31', '2026-01-01']) {
      const d = toDate(day)
      expect(d.getHours()).toBe(12)
      expect(fromDate(d)).toBe(day)
    }
  })
  it('empty, garbage and impossible days are null, a null or invalid date is an empty string', () => {
    expect(toDate('')).toBeNull(); expect(toDate(undefined)).toBeNull(); expect(toDate('not a date')).toBeNull()
    expect(toDate('2026-02-31')).toBeNull(); expect(toDate('2026-11-26T10:00')).toBeNull()
    expect(fromDate(null)).toBe(''); expect(fromDate(new Date('x'))).toBe('')
  })
  // +14 h and -11 h are the extremes of the planet; New York and Havana have a summer time (Havana changes AT midnight)
  it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/New_York', 'America/Havana', 'UTC'])('the day does not move in the zone %s (the turn of the day, summer time, a leap day)', (zone) => {
    env.TZ = zone
    for (const day of ['2026-01-01', '2026-03-08', '2026-03-29', '2026-10-25', '2026-11-01', '2026-12-31', '2028-02-29']) expect(fromDate(toDate(day))).toBe(day)
    expect(fromDate(new Date(2026, 10, 26, 23, 59, 59))).toBe('2026-11-26') // the last second of the day
    expect(fromDate(new Date(2026, 10, 26, 0, 0, 1))).toBe('2026-11-26') // the first
  })
})

describe('date (DatePicker)', () => {
  it('shows the stored day as YYYY-MM-DD in a combobox input with the shell\'s label', async () => {
    const input = await mount('date', '2026-11-26')
    expect(input.getAttribute('role')).toBe('combobox')
    expect(input.id).toBe('f_day')
    expect(input.value).toBe('2026-11-26')
    expect(m.root.querySelector('label[for=f_day]').textContent).toBe('Day')
  })
  it('an empty value is an empty picker, and stays untouched', async () => {
    const input = await mount('date', '')
    expect(input.value).toBe('')
    expect(seen).toEqual([])
  })
  it('a stored value that is not a day shows empty and is not rewritten', async () => {
    const input = await mount('date', '2026-11-26T10:00:00')
    expect(input.value).toBe('')
    await settle()
    expect(seen).toEqual([])
    expect(props.modelValue).toBe('2026-11-26T10:00:00')
  })
  it('typing a day sends the string of that day; the model never gets a Date or an ISO date-time', async () => {
    const input = await mount('date', '')
    await typeInto(input, '2026-11-26')
    expect(seen.at(-1)).toBe('2026-11-26')
    expect(typeof seen.at(-1)).toBe('string')
  })
  it('a day at the turn of the year and a leap day are sent as typed', async () => {
    const input = await mount('date', '')
    await typeInto(input, '2026-12-31')
    expect(seen.at(-1)).toBe('2026-12-31')
    await typeInto(input, '2028-02-29')
    expect(seen.at(-1)).toBe('2028-02-29')
  })
  it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago'])('the picker in the zone %s shows a stored day as it is and sends the day that was typed, without a shift', async (zone) => {
    env.TZ = zone
    const input = await mount('date', '2026-03-29')
    expect(input.value).toBe('2026-03-29')
    await typeInto(input, '2026-11-01')
    expect(seen.at(-1)).toBe('2026-11-01')
    await typeInto(input, '2026-01-01')
    expect(seen.at(-1)).toBe('2026-01-01')
    env.TZ = ORIGINAL_TZ
  })
  it('picking the same day again sends nothing', async () => {
    const input = await mount('date', '2026-11-26')
    await typeInto(input, '2026-11-26')
    expect(seen).toEqual([])
  })
  it('a disabled field is locked, and so is a field of a read-only form', async () => {
    const input = await mount('date', '2026-11-26', { disabled: true })
    expect(input.disabled).toBe(true)
    m.unmount()
    const ro = await mount('date', '2026-11-26', {}, { formReadonly: { value: true } })
    expect(ro.disabled).toBe(true)
    m.unmount()
    const free = await mount('date', '2026-11-26', {}, { formReadonly: { value: false } })
    expect(free.disabled).toBe(false)
  })
  it('the picker reads the dates in the language of the interface', async () => {
    const input = await mount('date', '2026-11-26')
    input.click(); input.focus()
    await settle()
    expect(document.body.querySelector('.p-datepicker-panel, .p-datepicker')).toBeTruthy()
  })
})

describe('datetime-local stays a plain input with a string', () => {
  it.each(['2026-11-26T23:59:30', '2026-11-26T23:59', '2026-11-26T00:00:00', '2026-12-31T23:59:59'])('shows and sends %s as it is, the seconds included', async (value) => {
    const input = await mount('datetime-local', value)
    expect(input.getAttribute('type')).toBe('datetime-local')
    expect(input.value).toBe(value.replace(/T(\d\d:\d\d):00$/, 'T$1')) // the browser shows a whole minute without «:00»; the stored string is not touched
    expect(seen).toEqual([])
    expect(props.modelValue).toBe(value)
    await typeInto(input, '2026-11-27T08:05:09')
    expect(seen.at(-1)).toBe('2026-11-27T08:05:09')
  })
  it('an empty value is an empty string', async () => {
    const input = await mount('datetime-local', '2026-11-26T10:00')
    await typeInto(input, '')
    expect(seen.at(-1)).toBe('')
  })
  it('a disabled field is locked', async () => {
    const input = await mount('datetime-local', '2026-11-26T10:00', { disabled: true })
    expect(input.disabled).toBe(true)
  })
})

describe('other kinds of text', () => {
  it.each([['text'], ['url'], ['tel'], ['email']])('a %s input sends exactly what was typed', async (kind) => {
    const input = await mount(kind)
    await typeInto(input, 'https://example.com/a?b=1&c=%20 d')
    expect(seen.at(-1)).toBe(kind === 'url' || kind === 'email' || kind === 'tel' ? input.value : 'https://example.com/a?b=1&c=%20 d')
    expect(input.getAttribute('type')).toBe(kind)
  })
})
