// @vitest-environment jsdom
// SPEC 13.3 I20: the sidebar of the editor is a MODELESS Drawer of PrimeVue (position left, no mask in effect, not dismissable) and a layer of the coordinator:
// a click on the page does not close it, hasOpenOverlay() does not count it, Escape steps back (full size, then «Структура», then collapsed), and an older overlay
// above it (history, media picker, a plugin layer: z 150-200) gets Escape first.
import { defineComponent, h, provide, reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { hasOpenOverlay, topCandidate, useLayer } from '@/components/ui/overlayStack.js'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import EditorSidebar from './EditorSidebar.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

vi.mock('./SidebarOutline.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarLibrary.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarForm.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarTemplate.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarTools.vue', () => ({ default: { render: () => null } }))

let mounted
let style
afterEach(async () => {
  mounted?.unmount()
  mounted = null
  style?.remove()
  style = null
  await resetAll()
})

const ui = () => ({ toggleFull: vi.fn(), collapseSb: vi.fn(), goSb: vi.fn() })
async function mount(over = {}, u = ui()) {
  const ed = reactive({ sb: 'outline', sbFull: false, sections: [], insertAt: 0, curSec: null, info: {}, pubById: {}, tplInfo: { chg: false, n: 0 }, template: null, pane: 'form', ...over })
  const Host = { setup() { provide(EDITOR_KEY, ed); provide(EDITOR_UI_KEY, u); return () => h(EditorSidebar) } }
  mounted = await mountWithPrimeVue(Host)
  await settle()
  return { ed, u }
}
const drawer = () => document.querySelector('.p-drawer.itk-ed-sb')

const primeCss = readFileSync(resolve(import.meta.dirname, '../../styles/prime.css'), 'utf8')

describe('EditorSidebar as a layer', () => {
  it('is a modeless Drawer: it does not count as an open overlay', async () => {
    await mount()
    expect(drawer()).not.toBeNull()
    expect(document.querySelector('[data-itk-modeless]')).not.toBeNull()
    expect(hasOpenOverlay()).toBe(false)
  })

  it('a click on the page behind does not close it', async () => {
    const { u } = await mount()
    document.body.click()
    document.querySelector('.p-drawer-mask').click()
    await settle()
    expect(drawer()).not.toBeNull()
    expect(u.collapseSb).not.toHaveBeenCalled()
    expect(u.goSb).not.toHaveBeenCalled()
  })

  it('Escape steps back: the full size first', async () => {
    const { u } = await mount({ sbFull: true })
    pressEscape(document.body)
    expect(u.toggleFull).toHaveBeenCalledTimes(1)
    expect(u.goSb).not.toHaveBeenCalled()
    expect(u.collapseSb).not.toHaveBeenCalled()
  })

  it('Escape in a form goes to «Структура»', async () => {
    const { u } = await mount({ sb: 'form' })
    pressEscape(document.body)
    expect(u.goSb).toHaveBeenCalledWith('outline', { focus: 'row' })
    expect(u.collapseSb).not.toHaveBeenCalled()
  })

  it('Escape in «Структура» collapses the panel', async () => {
    const { u } = await mount()
    pressEscape(document.body)
    expect(u.collapseSb).toHaveBeenCalledWith(true)
  })

  it('Tab leaves the panel: the focus-trap sentinels of PrimeVue are removed', async () => {
    await mount()
    expect(drawer().querySelectorAll(':scope > .p-hidden-accessible')).toHaveLength(0)
  })

  it('the mask is put under the old overlays (z 150-200) by prime.css', () => {
    expect(primeCss).toMatch(/\.p-drawer-mask\.itk-ed-sb-mask\s*\{\s*z-index:\s*45\s*!important/)
  })

  it('an older overlay above the sidebar takes Escape first, the sidebar stays', async () => {
    // jsdom takes the z-index of a stylesheet rule: the mask is at 45 as in the app, the old overlay at 150
    style = document.createElement('style')
    style.textContent = '.p-drawer-mask.itk-ed-sb-mask{z-index:45!important}.old-layer{position:fixed;z-index:150}'
    document.head.appendChild(style)
    const closeOld = vi.fn()
    const Old = defineComponent({
      setup() {
        const layer = useLayer({ close: closeOld })
        return () => h('div', { class: 'old-layer scrim', ...layer.bind, ref: (el) => { if (el) { document.body.appendChild(el); layer.bind.onShow() } } }, 'old')
      },
    })
    const { u } = await mount()
    const old = await mountWithPrimeVue(Old)
    await settle()
    expect(topCandidate().classList.contains('old-layer')).toBe(true)
    pressEscape(document.body)
    expect(closeOld).toHaveBeenCalledTimes(1)
    expect(u.collapseSb).not.toHaveBeenCalled()
    expect(u.goSb).not.toHaveBeenCalled()
    old.unmount()
  })
})
