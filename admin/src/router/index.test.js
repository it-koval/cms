// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { t } from '@/i18n/index.js'
import { resetToast, toastState } from '@/components/ui/useToast.js'
import { router } from './index.js'

vi.mock('@/stores/app.js', () => ({ app: {} }))
vi.mock('@/components/form/RichTextAsync.js', () => ({ preloadRichText: () => Promise.resolve() }))
vi.mock('./contentLocale.js', () => ({ installContentLocaleRouting() {} }))

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); resetToast() })

it('keeps the current screen and offers a reload when a route chunk fails', async () => {
  resetToast()
  vi.spyOn(Date, 'now').mockReturnValue(1e12)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  vi.stubGlobal('scrollTo', vi.fn())
  router.addRoute({ path: '/current', component: { render: () => null } })
  await router.push('/current')
  router.addRoute({ path: '/boom', component: () => Promise.reject(new Error('Failed to fetch dynamically imported module: x')) })
  await router.push('/boom').catch(() => {})
  expect(toastState.items).toHaveLength(1)
  expect(toastState.items[0].message).toBe(t('core.screen_load_failed'))
  expect(router.currentRoute.value.path).toBe('/current')
  expect(reload).not.toHaveBeenCalled()
})
