// @vitest-environment jsdom
// П4: DatePicker <-> 'YYYY-MM-DD' without a shift at the day boundary, in two extreme time zones plus DST zones.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { h, ref } from 'vue'
import DatePicker from 'primevue/datepicker'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { fromDate, toDate } from './dateAdapter.js'
import { installMatchMedia } from './setup.js'

const env = globalThis.process.env // Node's process: the runner is Node, eslint's browser globals do not know it
const ORIGINAL_TZ = env.TZ
beforeAll(() => installMatchMedia())
afterAll(() => { if (ORIGINAL_TZ === undefined) delete env.TZ; else env.TZ = ORIGINAL_TZ })
let mounted
afterEach(() => { mounted?.unmount(); mounted = null; document.body.innerHTML = '' })

// +14 h and -11 h are the extremes of the planet; New York and Havana have DST (Havana changes AT midnight).
const ZONES = ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/New_York', 'America/Havana', 'UTC']
const DAYS = ['2026-01-01', '2026-03-08', '2026-03-29', '2026-10-25', '2026-11-01', '2026-12-31', '2028-02-29']

describe('time zone switching works in this runner', () => {
  it.each(ZONES)('%s', (tz) => {
    env.TZ = tz
    const probe = new Date(2026, 0, 15, 12).getTimezoneOffset()
    const expected = { 'Pacific/Kiritimati': -840, 'Pacific/Pago_Pago': 660, 'America/New_York': 300, 'America/Havana': 300, UTC: 0 }[tz]
    expect(probe).toBe(expected)
  })
})

describe('adapter', () => {
  it.each(ZONES)('%s: round trip of every boundary day, Date is local noon', (tz) => {
    env.TZ = tz
    for (const day of DAYS) {
      const d = toDate(day)
      expect(d.getHours()).toBe(12)
      expect(fromDate(d)).toBe(day)
    }
  })

  it('naive conversions DO shift (why the adapter exists)', () => {
    env.TZ = 'America/New_York'
    expect(fromDate(new Date('2026-03-29'))).toBe('2026-03-28') // UTC midnight read in a western zone
    expect(new Date(2026, 2, 29).toISOString().slice(0, 10)).toBe('2026-03-29') // New York midnight is +4 h UTC: same day here...
    env.TZ = 'Pacific/Kiritimati'
    expect(new Date(2026, 2, 29).toISOString().slice(0, 10)).toBe('2026-03-28') // ...but a day earlier at +14
    expect(new Date(2026, 2, 29, 12).toISOString().slice(0, 10)).toBe('2026-03-28') // even noon: +14 h means 22:00 UTC the day before
    // so toISOString() is wrong at both noon and midnight, only local fields (dayOf) are right:
    expect(fromDate(toDate('2026-03-29'))).toBe('2026-03-29')
  })

  it('empty, garbage and impossible days give null / empty string', () => {
    for (const bad of ['', null, undefined, 'x', '2026-3-1', '2026-02-31', '2026-13-01', '2026-00-10']) expect(toDate(bad)).toBeNull()
    for (const bad of [null, undefined, '', new Date('x')]) expect(fromDate(bad)).toBe('')
  })
})

async function field(initial, extra = {}) {
  const model = ref(initial)
  const emitted = []
  mounted = await mountProto({
    render: () => h(DatePicker, {
      inputId: 'd', dateFormat: 'yy-mm-dd', showButtonBar: true, manualInput: true, appendTo: 'self', ...extra,
      modelValue: toDate(model.value),
      'onUpdate:modelValue': (v) => { emitted.push(v); model.value = fromDate(v) },
    }),
  })
  await flushPromises()
  return { model, emitted, input: () => mounted.el.querySelector('input') }
}

describe('DatePicker with the adapter', () => {
  it.each(ZONES)('%s: shows the stored day, typing a day and clicking a calendar cell give the same strings', async (tz) => {
    env.TZ = tz
    for (const day of ['2026-03-29', '2026-12-31']) {
      const f = await field(day)
      expect(f.input().value).toBe(day) // shown exactly as stored
      // typing: parseValue builds local midnight; fromDate reads local fields
      const i = f.input()
      i.value = '2026-03-08'
      i.dispatchEvent(new Event('input', { bubbles: true }))
      await flushPromises()
      expect(f.model.value).toBe('2026-03-08')
      mounted.unmount()
    }
    mounted = null
  })

  it.each(ZONES)('%s: clicking a day in the calendar', async (tz) => {
    env.TZ = tz
    const f = await field('2026-03-29')
    f.input().dispatchEvent(new Event('click', { bubbles: true })) // opens the panel
    f.input().focus()
    mounted.el.querySelector('input').click()
    await flushPromises()
    const cells = [...document.querySelectorAll('.p-datepicker-day:not(.p-datepicker-day-other-month)')].filter((c) => c.textContent.trim() === '15')
    // calendar shows March 2026 around the current value
    expect(document.querySelector('.p-datepicker-select-month, .p-datepicker-month')?.textContent).toBeTruthy()
    expect(cells.length).toBe(1)
    cells[0].click()
    await flushPromises()
    expect(f.model.value).toBe('2026-03-15')
    expect(f.input().value).toBe('2026-03-15')
  })

  it.each([['yy-mm-dd', '2026-03-29'], ['dd.mm.yy', '29.03.2026'], ['mm/dd/yy', '03/29/2026']])('dateFormat %s (a locale format) still gives YYYY-MM-DD in the model, in the extreme zones', async (fmt, shown) => {
    for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
      env.TZ = tz
      const f = await field('2026-03-29', { dateFormat: fmt })
      expect(f.input().value).toBe(shown)
      const typed = fmt === 'yy-mm-dd' ? '2026-12-31' : fmt === 'dd.mm.yy' ? '31.12.2026' : '12/31/2026'
      f.input().value = typed
      f.input().dispatchEvent(new Event('input', { bubbles: true }))
      await flushPromises()
      expect(f.model.value).toBe('2026-12-31')
      mounted.unmount()
    }
    mounted = null
  })

  it('clear button and empty value: model "" and null emitted', async () => {
    const f = await field('2026-03-29')
    f.input().click()
    await flushPromises()
    const clear = [...document.querySelectorAll('.p-datepicker-buttonbar button')].find((b) => /clear|очист/i.test(b.textContent + b.getAttribute('aria-label')))
    expect(clear).toBeTruthy()
    clear.click()
    await flushPromises()
    expect(f.model.value).toBe('')
    expect(f.emitted.at(-1)).toBeNull()
    expect(f.input().value).toBe('')
  })

  it('manual input of an invalid text does not emit a bogus day', async () => {
    const f = await field('2026-03-29')
    const before = f.emitted.length
    f.input().value = '2026-02-31x'
    f.input().dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
    expect(f.emitted.length - before).toBe(0) // nothing emitted for text that is not a day
    expect(f.model.value).toBe('2026-03-29') // the model keeps the last valid day
    expect(f.input().value).toBe('2026-02-31x') // ...while the text stays until blur
    f.input().dispatchEvent(new Event('blur'))
    await flushPromises()
    expect(f.input().value).toBe('2026-03-29') // blur puts the last valid day back
    expect(f.emitted.length - before).toBe(0)
  })

  it('disabled and readonly-by-disabled: no editable input, no panel (SPEC readonly = disabled)', async () => {
    const f = await field('2026-03-29', { disabled: true })
    expect(f.input().disabled).toBe(true)
    f.input().click()
    await flushPromises()
    expect(document.querySelector('.p-datepicker-panel')).toBeNull()
    expect(f.input().value).toBe('2026-03-29')
  })
})
