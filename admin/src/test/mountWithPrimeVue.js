// The one test helper for components that use PrimeVue (SPEC 9.2). Use it in a test file with `// @vitest-environment jsdom`.
//   const { root, vm, unmount } = await mountWithPrimeVue(Component, { props, slots, global: { router, provide, components } })
// It installs PrimeVue with the production function installPrimeVue (the same code as in the app, the `tooltip` directive included) with theme 'none': no styles are injected into the document.
// Without a router, `RouterLink` / `router-link` is a stub that draws <a :href="to">. Teleport works in jsdom (the SSR context key of overlaySafety.test.js).
import { createApp, h, nextTick, ref, ssrContextKey } from 'vue'
import { installPrimeVue } from '@/primevue/install.js'

/** A router-less RouterLink: a plain link to the address, with the slot inside. */
export const RouterLinkStub = {
  name: 'RouterLink',
  props: { to: { type: [String, Object], default: '' } },
  render() {
    const to = typeof this.to === 'string' ? this.to : this.to.path || ''
    return h('a', { href: to }, this.$slots.default && this.$slots.default())
  },
}

/**
 * Mounts `component` into a container in document.body.
 * Returns { app, root, vm, unmount }: `root` is the container element, `vm` the instance of the component itself (its public instance), `unmount()` unmounts the app,
 * removes the container and everything the component left in the body (overlays, toasts).
 * `global`: { router (a real router, instead of the stub), provide: { key: value }, components: { Name: component } }.
 */
export async function mountWithPrimeVue(component, { props = {}, slots = {}, global = {} } = {}) {
  const before = new Set(document.body.children)
  const root = document.createElement('div')
  document.body.appendChild(root)
  const inner = ref(null)
  const app = createApp({ render: () => h(component, { ...props, ref: inner }, slots) })
  app.provide(ssrContextKey, { modules: new Set() })
  await installPrimeVue(app, { theme: 'none' })
  if (global.router) {
    app.use(global.router)
  } else {
    app.component('RouterLink', RouterLinkStub)
    app.component('router-link', RouterLinkStub)
  }
  for (const [key, value] of Object.entries(global.provide || {})) app.provide(key, value)
  for (const [name, definition] of Object.entries(global.components || {})) app.component(name, definition)
  app.mount(root)
  await nextTick()
  return {
    app,
    root,
    get vm() {
      return inner.value
    },
    unmount() {
      app.unmount()
      for (const el of [...document.body.children]) if (!before.has(el)) el.remove()
    },
  }
}
