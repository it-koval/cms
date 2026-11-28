// @vitest-environment jsdom
// Review of stage E1: a locale chunk that did not load must not stop the admin (main.js goes on to show keys); PrimeVue falls back to its built-in English texts.
import { createApp, h } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import Button from 'primevue/button'

vi.mock('./locale.js', () => ({ primeLocale: vi.fn(() => Promise.reject(new Error('chunk did not load'))) }))

describe('installPrimeVue when the locale does not load', () => {
  it('does not throw, logs the error, and the app mounts with the built-in PrimeVue locale', async () => {
    const { installPrimeVue, primeConfig } = await import('./install.js')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const app = createApp({ render: () => h(Button, { label: 'Go' }) })
    await expect(installPrimeVue(app, { theme: 'none' })).resolves.toBe(app)
    expect(error).toHaveBeenCalledTimes(1)
    const root = document.createElement('div')
    document.body.append(root)
    app.mount(root)
    expect(root.querySelector('button.p-button')?.textContent).toContain('Go')
    expect(app.config.globalProperties.$primevue.config.locale.accept).toBeTruthy()
    app.unmount()
    error.mockRestore()
    expect('locale' in primeConfig(undefined)).toBe(false)
    expect(primeConfig({ accept: 'x' }).locale).toEqual({ accept: 'x' })
  })
})
