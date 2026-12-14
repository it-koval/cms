// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(async () => {
  vi.resetModules()
  const { initI18n } = await import('@/i18n/index.js')
  await initI18n('en')
})
afterEach(() => {
  delete window.ITK_ADMIN
  vi.restoreAllMocks()
})

it('starts with English when the shell gives no language', async () => {
  const { langState } = await import('./locales.js')
  expect(langState).toEqual({ main: 'en', list: [{ code: 'en', name: 'English' }], current: 'en' })
})

it('starts with the main language of the shell', async () => {
  window.ITK_ADMIN = { mainLocale: 'ru' }
  const { langState, knownName } = await import('./locales.js')
  expect(langState).toEqual({ main: 'ru', list: [{ code: 'ru', name: knownName('ru') }], current: 'ru' })
})

it.each(['EN!', '', null])('ignores a value that is not a language code (%j)', async (mainLocale) => {
  window.ITK_ADMIN = { mainLocale }
  const { langState } = await import('./locales.js')
  expect(langState.main).toBe('en')
})

it('the empty schema starts in the same language', async () => {
  window.ITK_ADMIN = { mainLocale: 'kk' }
  const { startMain } = await import('./locales.js')
  const { schema } = await import('@/schema/registry.js')
  expect(startMain()).toBe('kk')
  expect(schema.mainLocale).toBe(startMain())
})

it('normalizeLanguages with nothing falls back to the start language', async () => {
  const { normalizeLanguages } = await import('@/api/site.js')
  expect(normalizeLanguages(null).main).toBe('en')
})

it('starts the store and a dashboard without languages in the site language even outside the catalog', async () => {
  window.ITK_ADMIN = { mainLocale: 'pt' }
  const { app } = await import('@/stores/app.js')
  const { http } = await import('@/api/http.js')
  const { getDashboard } = await import('@/api/site.js')
  const languages = { main: 'pt', list: [{ code: 'pt', name: 'PT' }] }
  expect(app.locale).toBe('pt')
  expect(app.languages).toEqual(languages)
  vi.spyOn(http, 'get').mockResolvedValue({})
  expect((await getDashboard()).languages).toEqual(languages)
})
