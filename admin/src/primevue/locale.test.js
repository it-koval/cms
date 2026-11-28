// SPEC 5: primelocale of the interface language with our texts on top. No Cyrillic literals here (check:i18n): the texts are read from the catalogues on disk.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { initI18n, t } from '@/i18n/index.js'
import { OVERRIDES, loaders, primeLocale, withOverrides } from './locale.js'

const at = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj)
const catalogue = (code) => JSON.parse(readFileSync(`src/i18n/${code}/primevue.json`, 'utf8'))
const CODES = ['en', 'ru', 'kk']

describe('the override table (SPEC 5.4)', () => {
  it('has 28 keys, unique, all in the area primevue', () => {
    expect(OVERRIDES).toHaveLength(28)
    expect(new Set(OVERRIDES.map(([, key]) => key)).size).toBe(28)
    expect(OVERRIDES.every(([, key]) => key.startsWith('primevue.'))).toBe(true)
  })

  it.each(CODES)('%s: every key of the table is in the catalogue, the catalogue has nothing else', (code) => {
    expect(Object.keys(catalogue(code)).sort()).toEqual(OVERRIDES.map(([, key]) => key).sort())
  })
})

describe.each(CODES)('primeLocale(%s)', (code) => {
  it('has our text at every path of the table and keeps everything else of primelocale', async () => {
    await initI18n(code)
    const locale = await primeLocale(code)
    const own = catalogue(code)
    for (const [path, key] of OVERRIDES) expect(at(locale, path), `${code}: ${path}`).toBe(own[key])
    const base = await loaders[code]()
    expect(Object.keys(locale).sort()).toEqual(Object.keys(base).sort())
    expect(Object.keys(locale.aria).sort()).toEqual(Object.keys(base.aria).sort())
    expect(locale.monthNames).toEqual(base.monthNames)
    expect(locale.dateFormat).toBe(base.dateFormat)
  })

  it('keeps the placeholders {0} and {page} for PrimeVue to fill', async () => {
    await initI18n(code)
    const locale = await primeLocale(code)
    expect(locale.selectionMessage).toContain('{0}')
    expect(locale.searchMessage).toContain('{0}')
    expect(locale.aria.pageLabel).toContain('{page}')
  })

  it('does not change the shared module object of primelocale', async () => {
    await initI18n(code)
    const base = await loaders[code]()
    const before = JSON.stringify(base)
    await primeLocale(code)
    expect(JSON.stringify(base)).toBe(before)
  })
})

it("primeLocale('kk') returns an object with aria and the calendar names", async () => {
  await initI18n('kk')
  const locale = await primeLocale('kk')
  expect(locale.aria).toBeTruthy()
  expect(locale.monthNames).toHaveLength(12)
  expect(locale.dayNames).toHaveLength(7)
  expect([locale.firstDayOfWeek, locale.dateFormat]).toEqual([1, 'dd.mm.yy'])
})

it('an unknown language gives the English messages', async () => {
  await initI18n('en')
  expect((await primeLocale('de')).today).toBe(catalogue('en')['primevue.today'])
})

it('t() without parameters leaves a placeholder alone: the texts of the catalogue are not eaten by it', async () => {
  await initI18n('en')
  expect(t('primevue.selection_message')).toBe('{0} selected')
  expect(t('primevue.aria_page')).toBe('Page {page}')
})

it('a key the catalogue does not know keeps the text of primelocale', () => {
  const base = { today: 'T', aria: { close: 'C' } }
  expect(withOverrides(base, (key) => key, [['today', 'x.today'], ['aria.close', 'x.close']])).toEqual(base)
  expect(withOverrides(base, () => 'mine', [['aria.close', 'x.close']])).toEqual({ today: 'T', aria: { close: 'mine' } })
})

it('the paths in import() are literals, no template strings (Rollup then makes one chunk per language)', () => {
  const source = readFileSync('src/primevue/locale.js', 'utf8')
  for (const code of CODES) expect(source).toContain(`import('primelocale/js/${code}.js')`)
  expect(source).not.toMatch(/import\(`/)
  expect(Object.keys(loaders)).toEqual(CODES)
})
