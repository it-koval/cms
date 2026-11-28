// @vitest-environment jsdom
// Review of stage E1: Icon draws <i class="ic pi …"> (no <svg>), so the screens' CSS must address `.ic`, not `svg`.
// Each case: the rule in the component's source uses `.ic`, and the markup Icon really draws is matched by it; the neighbouring unchanged case (no icon) is not.
import { createApp, h, nextTick, ssrContextKey } from 'vue'
import { describe, expect, it } from 'vitest'
import Icon from '@/components/ui/Icon.vue'
import iconSource from '@/components/ui/Icon.vue?raw'
import { clientComponent } from '@/test/clientComponent.js'
import bell from './notifications/NotificationBell.vue?raw'
import menuRow from './settings/MenuRow.vue?raw'
import folderTree from './media/FolderTree.vue?raw'

clientComponent(Icon, iconSource)

async function draw(render) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({ render })
  app.provide(ssrContextKey, { modules: new Set() })
  app.mount(host)
  await nextTick()
  const out = host.firstElementChild
  const result = { html: host.innerHTML, el: out }
  app.unmount()
  return result
}

describe('CSS selectors that used to find the icon by its <svg> tag', () => {
  it('NotificationBell: a row with a link has an .ic (three columns), a row without has none (two columns)', async () => {
    expect(bell).toContain('.nt-row:not(:has(.ic)){grid-template-columns:10px 1fr}')
    expect(bell).not.toMatch(/:has\(svg\)/)
    expect(bell).toContain('grid-template-columns:10px 1fr 16px')
    const withLink = await draw(() => h('button', { class: 'nt-row' }, [h('span'), h('span'), h(Icon, { name: 'chevR', size: 's14' })]))
    const noLink = await draw(() => h('button', { class: 'nt-row' }, [h('span'), h('span')]))
    expect(withLink.el.querySelector('.ic')).not.toBeNull()
    expect(withLink.el.querySelector('svg')).toBeNull()
    expect(noLink.el.querySelector('.ic')).toBeNull()
  })

  it('MenuRow: the warning icon is found by .mr-warn .ic', async () => {
    expect(menuRow).toContain('.mr-warn .ic{flex:none;color:var(--amber);margin-top:1px}')
    expect(menuRow).not.toMatch(/\.mr-warn svg/)
    const { el } = await draw(() => h('div', { class: 'mr-warn' }, [h(Icon, { name: 'warn', size: 's16' })]))
    expect(el.querySelector('.ic')).not.toBeNull()
  })

  it('FolderTree: the icons of the handle and the menu button are found by .ic (the chevron of the toggle is now the one of Tree)', async () => {
    expect(folderTree).not.toMatch(/\.ft-[\w-]+ svg/)
    expect(folderTree).not.toContain('.ft-tg')
    const { el } = await draw(() => h('button', { class: 'ft-grip' }, [h(Icon, { name: 'grip', size: 's16' })]))
    expect(el.querySelector('.ic')).not.toBeNull()
  })
})
