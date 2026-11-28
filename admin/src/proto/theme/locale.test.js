// @vitest-environment jsdom
// P6, SPEC 5: primelocale kk, the overrides of SPEC 5.4, the placeholders {0} and {page}. No Cyrillic literals here (check:i18n): the kk texts are read from the package.
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import DatePicker from 'primevue/datepicker'
import MultiSelect from 'primevue/multiselect'
import Paginator from 'primevue/paginator'
import { addMessages, t } from '@/i18n/index.js'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import './matchMedia.js'
import { OVERRIDES, loaders, primeLocale, withOverrides } from './primeLocale.js'
import { ROOT } from './testSite.js'

const at = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj)

// the keys are held in a constant: check:i18n reads every literal t('...') as a key of the real catalogues, and these two exist only in the test
const K = { sel: 'primevue.t_sel', page: 'primevue.t_page', missing: 'primevue.t_missing' }

let mounted
afterEach(() => { mounted?.unmount(); mounted = null })

describe('primelocale kk (and ru, en)', () => {
  it('each language has 72 keys and 60 aria keys, the same names in all three', async () => {
    const [en, ru, kk] = await Promise.all(['en', 'ru', 'kk'].map(primeLocale))
    for (const l of [en, ru, kk]) { expect(Object.keys(l)).toHaveLength(72); expect(Object.keys(l.aria)).toHaveLength(60) }
    expect(Object.keys(kk).sort()).toEqual(Object.keys(en).sort())
    expect(Object.keys(kk.aria).sort()).toEqual(Object.keys(en.aria).sort())
    expect(Object.keys(ru.aria).sort()).toEqual(Object.keys(en.aria).sort())
  })

  it("primeLocale('kk') has aria and the calendar names: 12 months, 7 days, week starts on Monday, dd.mm.yy", async () => {
    const kk = await primeLocale('kk')
    expect(kk.aria).toBeTruthy()
    expect(kk.monthNames).toHaveLength(12)
    expect(kk.monthNamesShort).toHaveLength(12)
    expect(kk.dayNames).toHaveLength(7)
    expect(kk.dayNamesMin).toHaveLength(7)
    expect([kk.firstDayOfWeek, kk.dateFormat]).toEqual([1, 'dd.mm.yy'])
  })

  it('an unknown language falls back to en; the exports are named (no default), as SPEC 5.1 says', async () => {
    expect(await primeLocale('de')).toBe(await primeLocale('en'))
    const mod = await import('primelocale/js/kk.js')
    expect(mod.default).toBeUndefined()
    expect(Object.keys(mod)).toEqual(['kk'])
  })

  it('import() paths are literals, no template strings (so Rollup makes one chunk per language)', () => {
    const src = readFileSync(`${ROOT}src/proto/theme/primeLocale.js`, 'utf8')
    expect(src).toMatch(/import\('primelocale\/js\/kk\.js'\)/)
    expect(src).not.toMatch(/import\(`/)
    expect(Object.keys(loaders)).toEqual(['en', 'ru', 'kk'])
  })
})

describe('SPEC 5.4 override table', () => {
  it('28 keys, every path exists in primelocale en, ru and kk, catalogue keys are unique and start with primevue.', async () => {
    expect(OVERRIDES).toHaveLength(28)
    expect(new Set(OVERRIDES.map(([, key]) => key)).size).toBe(28)
    for (const [path, key] of OVERRIDES) {
      expect(key.startsWith('primevue.'), key).toBe(true)
      for (const code of ['en', 'ru', 'kk']) expect(typeof at(await primeLocale(code), path), `${code}: ${path}`).toBe('string')
    }
  })

  it('the placeholders are in the primelocale texts: {0} in selectionMessage and searchMessage, {page} in aria.pageLabel (all three languages)', async () => {
    for (const code of ['en', 'ru', 'kk']) {
      const l = await primeLocale(code)
      expect(l.selectionMessage, code).toContain('{0}')
      expect(l.searchMessage, code).toContain('{0}')
      expect(l.aria.pageLabel, code).toContain('{page}')
    }
  })
})

describe('placeholders survive t() and the override mechanism', () => {
  it('t(key) without parameters returns {0} and {page} untouched; t(key, params) would eat them: call it without', () => {
    addMessages('ru', { [K.sel]: 'XX {0} selected', [K.page]: 'XX page {page}' })
    expect(t(K.sel)).toBe('XX {0} selected')
    expect(t(K.page)).toBe('XX page {page}')
    expect(t(K.page, { page: 3 })).toBe('XX page 3') // the hazard the SPEC warns about
    expect(t(K.sel, { other: 1 })).toBe('XX {0} selected') // a name that is not given stays as it is
  })

  it('withOverrides: our text replaces primelocale, the others stay, the shared module object is not changed, a missing key keeps primelocale', async () => {
    addMessages('ru', { [K.sel]: 'XX {0} selected', [K.page]: 'XX page {page}' })
    const kk = await primeLocale('kk')
    const before = JSON.stringify(kk)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const table = [['selectionMessage', K.sel], ['aria.pageLabel', K.page], ['clear', K.missing]]
    const out = withOverrides(kk, t, table)
    expect(out.selectionMessage).toBe('XX {0} selected')
    expect(out.aria.pageLabel).toBe('XX page {page}')
    expect(out.clear).toBe(kk.clear) // t returned the key itself: not in the catalogue
    expect(out.searchMessage).toBe(kk.searchMessage)
    expect(out.monthNames).toBe(kk.monthNames)
    expect(JSON.stringify(kk)).toBe(before)
    expect(out).not.toBe(kk)
    expect(out.aria).not.toBe(kk.aria)
    console.warn.mockRestore()
  })
})

describe('real components fill the placeholders (kk)', () => {
  const mountWith = async (vnodes, overrides) => {
    mounted = await mountProto({ render: () => h('div', vnodes) }, { code: 'kk' })
    if (overrides) Object.assign(mounted.app.config.globalProperties.$primevue.config.locale, overrides)
    await nextTick()
    await flushPromises()
    return mounted.el
  }

  it('MultiSelect label: the kk selectionMessage with {0} = 3; with our text the same number goes into our text', async () => {
    const kk = await primeLocale('kk')
    const props = { modelValue: [1, 2, 3], options: [1, 2, 3, 4].map((n) => ({ label: `Item ${n}`, value: n })), optionLabel: 'label', optionValue: 'value', maxSelectedLabels: 1 }
    let el = await mountWith([h(MultiSelect, props)])
    expect(el.querySelector('.p-multiselect-label').textContent.trim()).toBe(kk.selectionMessage.replace('{0}', '3'))
    mounted.unmount()
    el = await mountWith([h(MultiSelect, props)], { selectionMessage: 'XX {0} selected' })
    expect(el.querySelector('.p-multiselect-label').textContent.trim()).toBe('XX 3 selected')
  })

  it('Paginator: page buttons get aria-label from aria.pageLabel with {page} replaced', async () => {
    const kk = await primeLocale('kk')
    let el = await mountWith([h(Paginator, { rows: 10, totalRecords: 35 })])
    const labels = [...el.querySelectorAll('.p-paginator-page')].map((b) => b.getAttribute('aria-label'))
    expect(labels).toEqual([1, 2, 3, 4].map((n) => kk.aria.pageLabel.replace('{page}', String(n))))
    mounted.unmount()
    el = await mountWith([h(Paginator, { rows: 10, totalRecords: 35 })], { aria: { ...kk.aria, pageLabel: 'XX page {page}' } })
    expect([...el.querySelectorAll('.p-paginator-page')].map((b) => b.getAttribute('aria-label'))).toEqual(['XX page 1', 'XX page 2', 'XX page 3', 'XX page 4'])
  })

  it('DatePicker (inline): month name, week days and the first day of the week come from kk', async () => {
    const kk = await primeLocale('kk')
    const el = await mountWith([h(DatePicker, { inline: true, modelValue: new Date(2026, 10, 5) })])
    expect(el.querySelector('.p-datepicker-select-month').textContent.trim()).toBe(kk.monthNames[10])
    const days = [...el.querySelectorAll('.p-datepicker-calendar thead th')].map((d) => d.textContent.trim())
    expect(days).toHaveLength(7) // no week-number column
    expect(days).toEqual([1, 2, 3, 4, 5, 6, 0].map((i) => kk.dayNamesMin[i])) // Monday first
    expect(el.querySelector('.p-datepicker-select-year').textContent.trim()).toBe('2026')
  })
})
