// @vitest-environment jsdom
// The helper calls the production installPrimeVue (SPEC 9.2); on stage 1 it has no `overlays` option.
import { defineComponent, h, inject, resolveComponent } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import Button from 'primevue/button'
import { mountWithPrimeVue } from './mountWithPrimeVue.js'
import * as install from '@/primevue/install.js'

const Link = defineComponent({ render: () => h('div', [h(resolveComponent('router-link'), { to: '/pages' }, () => 'Pages')]) })

describe('mountWithPrimeVue', () => {
  it('mounts a PrimeVue component into the body', async () => {
    const { root, unmount } = await mountWithPrimeVue(Button, { props: { label: 'Go' } })
    expect(document.body.contains(root)).toBe(true)
    expect(root.querySelector('button.p-button')?.textContent).toContain('Go')
    unmount()
  })

  it('installs PrimeVue with the production installPrimeVue: theme none, the services and the tooltip directive', async () => {
    const spy = vi.spyOn(install, 'installPrimeVue')
    const { app, unmount } = await mountWithPrimeVue(Button, { props: { label: 'x' } })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][1]).toEqual({ theme: 'none' })
    expect(app._context.directives.tooltip).toBeTruthy()
    expect(app.config.globalProperties.$primevue.config.locale.today).toBeTruthy() // the messages of the interface language
    expect(app.config.globalProperties.$primevue.config.ripple).toBe(false)
    expect(app.config.globalProperties.$toast).toBeTruthy()
    expect(app.config.globalProperties.$confirm).toBeTruthy()
    expect(app.config.globalProperties.$primevue.config.theme).toBe('none') // no theme styles are made
    spy.mockRestore()
    unmount()
  })

  it('draws the stub RouterLink as <a href> when no router is given', async () => {
    const { root, unmount } = await mountWithPrimeVue(Link)
    const a = root.querySelector('a')
    expect(a?.getAttribute('href')).toBe('/pages')
    expect(a?.textContent).toBe('Pages')
    unmount()
  })

  it('passes provide and components, and exposes the instance of the component as vm', async () => {
    const Probe = defineComponent({ name: 'Probe', data: () => ({ value: inject('answer') }), render() { return h('span', this.value) } })
    const { root, vm, unmount } = await mountWithPrimeVue(Probe, { global: { provide: { answer: 42 }, components: { Extra: Button } } })
    expect(root.textContent).toBe('42')
    expect(vm.value).toBe(42)
    unmount()
  })

  it('unmount() removes the container and what the component left in the body', async () => {
    const before = document.body.children.length
    const Leaves = defineComponent({ mounted() { const el = document.createElement('div'); el.className = 'p-dialog-mask'; document.body.appendChild(el) }, render: () => h('i') })
    const { root, unmount } = await mountWithPrimeVue(Leaves)
    expect(document.body.children.length).toBe(before + 2)
    unmount()
    expect(document.body.contains(root)).toBe(false)
    expect(document.body.children.length).toBe(before)
  })

  it('has no overlays option on stage 1 (AppOverlays arrives on stage 2)', async () => {
    const code = (await import('./mountWithPrimeVue.js?raw').then((m) => m.default)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '')
    expect(code).not.toMatch(/AppOverlays/)
    expect(code).not.toMatch(/overlays/)
  })
})
