// @vitest-environment jsdom
// The helper calls the production installPrimeVue (SPEC 9.2); the `overlays` option (stage 2) mounts AppOverlays, the host of toasts and confirmations, before the component.
import { defineComponent, h, inject, resolveComponent } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Button from 'primevue/button'
import { mountWithPrimeVue, resetOverlays } from './mountWithPrimeVue.js'
import { confirm } from '@/components/ui/useConfirm.js'
import { toast, toastState } from '@/components/ui/useToast.js'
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

  describe('the overlays option', () => {
    afterEach(() => resetOverlays())
    const settle = () => new Promise((resolve) => setTimeout(resolve, 60))

    it('without it there is no host: a toast stays in the queue and nothing is drawn', async () => {
      const { unmount } = await mountWithPrimeVue(Button, { props: { label: 'x' } })
      toast.show('Waiting', { timeout: 60000 })
      await settle()
      expect(document.querySelector('.p-toast')).toBeNull()
      expect(toastState.items).toHaveLength(1)
      unmount()
    })

    it('with it the host stands BEFORE the component: a toast is drawn, confirm() opens and is answered', async () => {
      const { root, unmount } = await mountWithPrimeVue(Button, { props: { label: 'Go' }, overlays: true })
      expect(root.querySelector('button.p-button')?.textContent).toContain('Go') // `vm` and the container are still the component's
      toast.show('Saved', { timeout: 60000 })
      const answer = confirm({ title: 'Sure?', confirmLabel: 'Yes!' })
      await settle()
      expect(document.querySelector('.p-toast-message')?.textContent).toContain('Saved')
      expect(document.querySelector('.p-dialog-title')?.textContent).toBe('Sure?')
      ;[...document.querySelectorAll('.p-dialog-footer button')].find((b) => b.textContent.trim() === 'Yes!').click()
      expect(await answer).toBe(true)
      unmount()
    })

    it('vm is the instance of the component, not of the host, and unmount() removes what the host left in the body', async () => {
      const before = document.body.children.length
      const m = await mountWithPrimeVue({ name: 'Probe', data: () => ({ value: 7 }), render() { return h('span', this.value) } }, { overlays: true })
      expect(m.vm.value).toBe(7)
      toast.show('x', { timeout: 60000 })
      await settle()
      m.unmount()
      expect(document.body.children.length).toBe(before)
    })
  })
})
