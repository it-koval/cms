// @vitest-environment jsdom
// The calendar: PrimeVue buttons for the navigation, SelectButton for «Месяц / Неделя», Tag for a draft, Message for the hint (SPEC 2.2).
import { afterEach, describe, expect, it } from 'vitest'
import CalendarView from './CalendarView.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
const day = new Date()
const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
async function mount(props = {}, phone = false) {
  vp.phone = phone
  mounted = await mountWithPrimeVue(CalendarView, { props: { rows: [{ id: 'a', title: 'First', date: iso, status: 'draft' }], start: 'date', titleOf: (r) => r.title, editable: true, ...props } })
  await settle()
  return mounted.root
}

describe('the bar', () => {
  it('has three PrimeVue buttons for the period and the mode as a SelectButton that never clears', async () => {
    const root = await mount()
    const bar = root.querySelector('.cv-bar')
    expect([...bar.querySelectorAll('.cv-nav button')].every((b) => b.classList.contains('p-button'))).toBe(true)
    expect(bar.querySelectorAll('.cv-nav button')).toHaveLength(3)
    const [month, week] = [...bar.querySelectorAll('.cv-mode button')]
    expect(month.getAttribute('aria-pressed')).toBe('true')
    month.click(); await settle()
    expect(month.getAttribute('aria-pressed')).toBe('true') // the same pick again keeps it
    week.click(); await settle()
    expect(week.getAttribute('aria-pressed')).toBe('true')
    expect(root.querySelector('.cv-grid').classList.contains('week')).toBe(true)
  })

  it('a draft record wears the Tag «Черновик» in the agenda of a phone; the hint is a Message with role status', async () => {
    const root = await mount({}, true)
    expect(root.querySelector('.cv-agenda .p-tag').textContent).toBe(t('collections.cal_draft'))
    expect(root.querySelector('.cv-hint').getAttribute('role')).toBe('status')
    expect(root.querySelector('.cv-hint').textContent).toContain(t('collections.cal_hint_open'))
  })
})
