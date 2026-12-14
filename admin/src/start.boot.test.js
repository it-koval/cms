// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { resetToast, toastState } from '@/components/ui/useToast.js'
import { t } from '@/i18n/index.js'
import { installPrimeVue } from './primevue/install.js'
import { start } from './start.js'

vi.mock('@/api/http.js', () => ({ boot: () => ({ user: {} }) }))
vi.mock('./stores/app.js', () => ({ initApp: vi.fn(() => Promise.resolve()), app: {} }))
vi.mock('./plugins/registry.js', () => ({ installPlugins: vi.fn() }))
vi.mock('./plugins/scripts.js', () => ({ loadPluginScripts: () => Promise.resolve() }))
vi.mock('./App.vue', () => ({ default: { render: () => null } }))
vi.mock('./router/index.js', () => ({ router: { install() {} } }))
vi.mock('./primevue/install.js', () => ({ installPrimeVue: vi.fn() }))

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); resetToast() })

it('rejects when the normal app cannot finish starting', async () => {
  vi.mocked(installPrimeVue).mockRejectedValueOnce(new Error('boom'))
  await expect(start()).rejects.toThrow('boom')
})

it('reports runtime component errors through the app handler', async () => {
  resetToast()
  vi.spyOn(Date, 'now').mockReturnValue(1e12)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(installPrimeVue).mockClear().mockResolvedValueOnce()
  document.body.innerHTML = '<div id="app"></div>'
  await start()
  const main = vi.mocked(installPrimeVue).mock.calls[0][0]
  const error = new Error('runtime boom')
  expect(main.config.errorHandler).toBeTypeOf('function')
  main.config.errorHandler(error)
  expect(console.error).toHaveBeenCalledWith(error)
  expect(toastState.items).toHaveLength(1)
  expect(toastState.items[0].message).toBe(t('core.something_failed'))
})
