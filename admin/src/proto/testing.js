// vitest helper for the prototype pages. Use in a test file with `// @vitest-environment jsdom`.
import { createApp, nextTick } from 'vue'
import { installProto } from './installProto.js'

/**
 * Mounts `component` inside the same PrimeVue Config as the dev route. Attached to document.body so overlays (teleported) work.
 * options: { props, code (interface language, default current), plugins: [] extra app.use() }.
 * Returns { app, el, unmount }; unmount() also removes the host element.
 */
export async function mountProto(component, { props = {}, code, plugins = [] } = {}) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const app = createApp(component, props)
  await installProto(app, { code })
  plugins.forEach((p) => app.use(p))
  app.mount(el)
  await nextTick()
  return {
    app,
    el,
    unmount() {
      app.unmount()
      el.remove()
    },
  }
}
