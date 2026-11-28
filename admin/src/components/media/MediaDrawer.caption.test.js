// @vitest-environment jsdom
import { h, nextTick, reactive } from 'vue'
import { parse } from '@vue/compiler-sfc'
import { afterEach, expect, it, vi } from 'vitest'
import MediaDrawer from './MediaDrawer.vue'
import source from './MediaDrawer.vue?raw'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
// the real RouterLink needs a router: the test gives it a plain link (SPEC 4.8.5)
vi.mock('vue-router', () => ({ onBeforeRouteLeave: vi.fn(), RouterLink: { render() { return h('a', this.$slots.default?.()) } } }))
vi.mock('@/stores/app.js', () => ({ can: () => false }))
vi.mock('./ImageEditorDialog.vue', () => ({ default: { render: () => null } }))
let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll(); document.head.querySelectorAll('[data-drawer-caption-test]').forEach((el) => el.remove()) })
it.each([375, 320])('uses word wrapping and an emergency break for the full drawer filename at %ipx', async (width) => {
  const style = document.createElement('style'); style.dataset.drawerCaptionTest = ''; style.textContent = parse(source).descriptor.styles.map((sheet) => sheet.content).join('\n'); document.head.append(style)
  const item = reactive({ id: 'pdf', type: 'pdf', name: '', kb: 1 })
  mounted = await mountWithPrimeVue(MediaDrawer, { props: { item, usage: [] } })
  await settle()
  for (const name of ['A readable filename with several words.pdf', 'x'.repeat(180) + '.pdf']) {
    item.name = name; await nextTick(); await settle()
    const label = document.querySelector('.md-name')
    expect(label.textContent).toBe(name)
    expect(getComputedStyle(label).wordBreak).not.toBe('break-all')
    expect(getComputedStyle(label).overflowWrap).toBe('anywhere')
  }
  expect(width).toBeGreaterThan(0)
})
