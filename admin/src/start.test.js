// @vitest-environment jsdom
// A person who must enrol the second factor: when the chunk of that screen is lost, the start does not end in an empty page but in a message with «Повторить» (a reload).
import { afterEach, expect, it, vi } from 'vitest'
import { settle } from '@/components/form/fieldTestKit.js'
import { t } from '@/i18n/index.js'
import { resetToast, toastState } from '@/components/ui/useToast.js'

vi.mock('@/api/http.js', () => ({ boot: () => ({ user: { twoFactor: { enrol: true } } }), logoutUrl: () => '/out' }))
vi.mock('./stores/app.js', () => ({ initApp: vi.fn(() => Promise.resolve()), app: {} }))
vi.mock('./plugins/registry.js', () => ({ installPlugins: vi.fn() }))
vi.mock('./plugins/scripts.js', () => ({ loadPluginScripts: () => Promise.resolve() }))
vi.mock('./App.vue', () => ({ default: { render: () => null } }))
vi.mock('./router/index.js', () => ({ router: { install() {} } }))
vi.mock('./views/TwoFactorEnrol.vue', () => { throw new Error('Failed to fetch dynamically imported module') })

afterEach(() => { document.body.innerHTML = '' })

it('a lost chunk of the enrol screen gives an error with «Повторить», not an empty page', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  document.body.innerHTML = '<div id="app"></div>'
  const { start } = await import('./start.js')
  await expect(start()).resolves.toBeUndefined()
  await settle()
  const root = document.getElementById('app')
  expect(root.textContent).toContain(t('core.app_open_failed'))
  const retry = [...root.querySelectorAll('button')].find((b) => b.textContent.includes(t('core.retry')))
  expect(retry).toBeTruthy()
})

it('reports preload failures without preventing the router error', async () => {
  resetToast()
  vi.spyOn(Date, 'now').mockReturnValue(1e12)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  document.body.innerHTML = '<div id="app"></div>'
  const { start } = await import('./start.js')
  await start()
  const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), {
    payload: new Error('Failed to fetch dynamically imported module: x'),
  })
  window.dispatchEvent(event)
  expect(toastState.items).toHaveLength(1)
  expect(toastState.items[0].message).toBe(t('core.screen_load_failed'))
  expect(event.defaultPrevented).toBe(false)
})
