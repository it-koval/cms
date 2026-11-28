// @vitest-environment jsdom
import { h, nextTick } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import MediaView from './MediaView.vue'
import { readFileSync } from 'node:fs'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'
const styles = readFileSync('src/styles/views.css', 'utf8')
const names = ['A readable photo caption with several words.jpg', 'a'.repeat(180) + '.jpg']
vi.mock('@/stores/app.js', () => ({ can: () => false }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('@/utils/viewport.js', () => ({ vp: { phone: true, compact: true, touch: true } }))
vi.mock('@/api/index.js', () => ({ api: { media: {
  list: async () => ({ items: names.map((name, id) => ({ id: String(id), name, type: 'pdf', kb: 1 })), total: 2, page: 1, perPage: 50 }),
  folders: async () => ({ folders: [], total: 2, unfiled: 2 }),
} } }))
vi.mock('@/components/media/FolderTree.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/media/MediaDrawer.vue', () => ({ default: { render: () => null } }))
let mounted
const tick = async () => { for (let i = 0; i < 5; i++) { await Promise.resolve(); await nextTick() } }
afterEach(async () => { mounted?.unmount(); mounted = null; await resetAll(); document.head.querySelectorAll('[data-caption-test]').forEach((el) => el.remove()) })
it.each([375, 320])('keeps complete worded and unbroken media captions with emergency wrapping at %ipx', async (width) => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  const style = document.createElement('style'); style.dataset.captionTest = ''; style.textContent = styles; document.head.append(style)
  mounted = await mountWithPrimeVue({ render: () => h(MediaView) }); await tick(); await settle()
  const host = mounted.root
  host.style.width = width + 'px'
  const captions = [...host.querySelectorAll('.mdi .nm')]
  expect(captions).toHaveLength(2)
  captions.forEach((caption, index) => {
    expect(caption.firstChild.textContent).toBe(names[index])
    const look = getComputedStyle(caption)
    expect(look.overflowWrap).toBe('anywhere')
    expect(look.maxWidth).toBe('100%')
    expect(look.wordBreak).not.toBe('break-all')
    expect(look.whiteSpace).not.toBe('nowrap')
  })
  // Discrimination check against the former declaration, without changing application files.
  const former = document.createElement('style'); former.dataset.captionTest = ''; former.textContent = '.mdi .nm{word-break:break-all}'; document.head.append(former)
  expect(getComputedStyle(captions[0]).wordBreak).toBe('break-all')
})

it('the type list shows «any type» for the empty value (Select alone would show a blank: the #value slot reads our model)', async () => {
  mounted = await mountWithPrimeVue({ render: () => h(MediaView) }); await tick(); await settle()
  expect(mounted.root.querySelector('.ml-bar .p-select-label').textContent.trim()).toBe(t('forms.media_type_any'))
})
