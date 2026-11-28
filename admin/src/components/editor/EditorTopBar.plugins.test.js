// @vitest-environment jsdom
// The buttons of plugins in the top bar of the page editor (window.ITK.registerPlugin({ editorActions })): the autosave is flushed first, `ctx.trigger` is the button the user pressed
// (on a phone «⋯»: its menu item is gone when the button runs), and a failing `run` makes one toast. The real EditorTopBar, as in mobileEditorLayout.test.js.
import { h, nextTick, provide, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { setLanguages } from '@/utils/locales.js'
import { t } from '@/i18n/index.js'
import { registerPlugin, resetPlugins } from '@/plugins/state.js'
import EditorTopBar from './EditorTopBar.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))
vi.mock('./PublishPopover.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/history/HistoryDrawer.vue', () => ({ default: { render: () => null } }))
vi.mock('./PageLangSelect.vue', () => ({ default: { render: () => null } }))

let mounted
const order = []
const ui = { setPane: vi.fn(), step: vi.fn(), setDevice: vi.fn(), toggleSb: vi.fn(), openSettings: vi.fn(), openPreview: vi.fn(), goSb: vi.fn() }
const editor = () => reactive({
  page: { title: 'Page' }, pageId: 'p1', pageTitle: 'Page', changes: [], save: 'saved', readOnly: false, locale: 'ru', pane: 'form', device: 'desktop', sb: null,
  canUndo: false, canRedo: false, canPublish: true, canDelete: false, awaiting: null, status: 'draft', pages: [], template: null, published: null,
  flushAll: vi.fn(async () => { order.push('flush') }), reloadDraft: vi.fn(),
})
async function mount(flushAll) {
  const ed = editor()
  if (flushAll) ed.flushAll = flushAll
  const Host = { setup() { provide(EDITOR_KEY, ed); provide(EDITOR_UI_KEY, ui); return () => h(EditorTopBar) } }
  mounted = await mountWithPrimeVue(Host, { overlays: true })
  return mounted.root
}
beforeEach(() => { vi.clearAllMocks(); order.length = 0; resetPlugins(); setLanguages({ main: 'ru', list: [{ code: 'ru' }] }) })
afterEach(async () => { mounted?.unmount(); mounted = null; resetPlugins(); await resetAll() })

describe('a button of a plugin', () => {
  it('on a desktop flushes the autosave, then runs with the button it was pressed on as ctx.trigger', async () => {
    const seen = []
    let finishFlush
    const flushed = new Promise((resolve) => { finishFlush = resolve })
    registerPlugin({ editorActions: { tag: { label: 'Tag', run(ctx) { order.push('run'); seen.push(ctx.trigger) } } } })
    const root = await mount(async () => { order.push('flush:start'); await flushed; order.push('flush') })
    const button = root.querySelector('button[aria-label="Tag"]')
    button.click()
    await nextTick()
    expect(order).toEqual(['flush:start'])
    expect(seen).toEqual([])
    finishFlush()
    await vi.waitFor(() => expect(order).toEqual(['flush:start', 'flush', 'run']))
    expect(seen).toEqual([button])
  })

  it('on a phone is a menu item of «⋯», and the trigger is the «⋯» button', async () => {
    vp.phone = true
    const seen = []
    let finishFlush
    const flushed = new Promise((resolve) => { finishFlush = resolve })
    registerPlugin({ editorActions: { tag: { label: 'Tag', run(ctx) { order.push('run'); seen.push(ctx.trigger) } } } })
    const root = await mount(async () => { order.push('flush:start'); await flushed; order.push('flush') })
    const more = root.querySelector(`button[aria-label="${t('editor.more_label')}"]`)
    more.click()
    let item
    await vi.waitFor(() => {
      item = [...document.querySelectorAll('.p-menu-item-link')].find((el) => el.textContent.trim() === 'Tag')
      expect(item).toBeTruthy()
    })
    item.click()
    await nextTick()
    expect(order).toEqual(['flush:start'])
    expect(seen).toEqual([])
    finishFlush()
    await vi.waitFor(() => expect(order).toEqual(['flush:start', 'flush', 'run']))
    expect(seen).toEqual([more])
  })

  it('has trigger null when the editor asks `when` (nothing was pressed yet)', async () => {
    const when = vi.fn(() => true)
    registerPlugin({ editorActions: { tag: { label: 'Tag', run() {}, when } } })
    await mount()
    expect(when).toHaveBeenCalled()
    expect(when.mock.calls.every(([ctx]) => ctx.trigger === null)).toBe(true)
  })

  it('a rejected run shows one toast with the message', async () => {
    registerPlugin({ editorActions: { tag: { label: 'Tag', run() { return Promise.reject(new Error('Window failed')) } } } })
    const root = await mount()
    root.querySelector('button[aria-label="Tag"]').click()
    await vi.waitFor(() => {
      const toasts = document.querySelectorAll('.p-toast-message')
      expect(toasts).toHaveLength(1)
      expect(toasts[0].textContent).toContain('Window failed')
    })
  })
})
