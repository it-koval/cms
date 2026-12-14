// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@/i18n/index.js'
import { attachToastHost, resetToast, toastState } from '@/components/ui/useToast.js'
import ToastEventBus from 'primevue/toasteventbus'
import { isLoadFailure, reportFailure } from './loadFailure.js'

let now = 1e12
let reload

beforeEach(() => {
  resetToast()
  now += 11000
  vi.spyOn(Date, 'now').mockReturnValue(now)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); resetToast() })

describe('load failure messages', () => {
  it.each([
    'Failed to fetch dynamically imported module: x',
    'error loading dynamically imported module',
    'Importing a module script failed.',
    'Unable to preload CSS for x',
    'ChunkLoadError',
  ])('recognises %s', (message) => {
    expect(isLoadFailure(new Error(message))).toBe(true)
  })

  it('distinguishes a normal error and a named chunk error', () => {
    expect(isLoadFailure(new Error('boom'))).toBe(false)
    expect(isLoadFailure({ name: 'ChunkLoadError' })).toBe(true)
  })

  it('queues a long error toast with a reload action until the host mounts', () => {
    const error = new Error('Failed to fetch dynamically imported module: x')
    const emit = vi.spyOn(ToastEventBus, 'emit')
    reportFailure(error)
    expect(toastState.items).toHaveLength(1)
    expect(toastState.items[0]).toMatchObject({
      message: t('core.screen_load_failed'), err: true, owner: 'load-failure', undoLabel: t('core.reload'),
    })
    expect(emit).not.toHaveBeenCalled()
    attachToastHost()
    expect(emit).toHaveBeenCalledWith('add', expect.objectContaining({ life: 60000 }))
    expect(console.error).toHaveBeenCalledWith(error)
    expect(reload).not.toHaveBeenCalled()
    toastState.items[0].undo()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reports ordinary errors with the general message', () => {
    reportFailure(new Error('boom'))
    expect(toastState.items[0].message).toBe(t('core.something_failed'))
    expect(reload).not.toHaveBeenCalled()
  })

  it('logs every failure, but shows at most one toast per ten seconds', () => {
    reportFailure(new Error('first'))
    reportFailure(new Error('second'))
    expect(toastState.items).toHaveLength(1)
    now += 11000
    vi.mocked(Date.now).mockReturnValue(now)
    reportFailure(new Error('third'))
    expect(toastState.items).toHaveLength(2)
    expect(console.error).toHaveBeenCalledTimes(3)
    expect(reload).not.toHaveBeenCalled()
  })
})
