// @vitest-environment jsdom
// The top bar of the page editor on a phone (SPEC 4.6.1 А1, 4.6.4): two Toolbars. Row 1: back, the name of the page, the language, «Опубликовать». Row 2: «Форма | Предпросмотр», undo / redo, «⋯».
// The real EditorTopBar is mounted (PrimeVue installed as in the app); only the panels it opens and the language select, which have their own tests, are stubs.
import { h, provide, reactive } from 'vue'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { setLanguages } from '@/utils/locales.js'
import { t } from '@/i18n/index.js'
import EditorTopBar from './EditorTopBar.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))
vi.mock('./PublishPopover.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/history/HistoryDrawer.vue', () => ({ default: { render: () => null } }))
vi.mock('./PageLangSelect.vue', async () => {
  const { h } = await import('vue')
  return { default: { render: () => h('button', { class: 'language-stub' }, 'TR') } }
})

let mounted
const ui = { setPane: vi.fn(), step: vi.fn(), setDevice: vi.fn(), toggleSb: vi.fn(), openSettings: vi.fn(), openPreview: vi.fn(), goSb: vi.fn() }
const editor = (extra = {}) => reactive({
  page: { title: 'Название страницы' }, pageId: 'p1', pageTitle: 'Название страницы', changes: [{}], save: 'saved', readOnly: false, locale: 'tr', pane: 'form', device: 'desktop', sb: null,
  canUndo: true, canRedo: false, canPublish: true, canDelete: false, awaiting: null, status: 'draft', pages: [], template: null, published: null, ...extra,
})
async function mount(ed) {
  // the keys of the editor are Symbols: a host component provides them (mountWithPrimeVue provides the string keys of `global.provide`)
  const Host = { setup() { provide(EDITOR_KEY, ed); provide(EDITOR_UI_KEY, ui); return () => h(EditorTopBar) } }
  mounted = await mountWithPrimeVue(Host)
  await settle()
  return mounted.root
}
beforeEach(() => { vi.clearAllMocks(); setLanguages({ main: 'ru', list: [{ code: 'ru' }, { code: 'tr' }] }) })
afterEach(() => { mounted?.unmount(); mounted = null; vp.phone = false; vp.touch = false; document.body.innerHTML = '' })

const fsCss = (name) => readFileSync(`src/styles/${name}`, 'utf8') // vitest runs in admin/

describe('phone', () => {
  it('keeps the page name, the language and the publish button on the first row, the secondary actions on the second', async () => {
    vp.phone = true
    const root = await mount(editor())
    const rows = root.querySelectorAll('.p-toolbar')
    expect(rows).toHaveLength(2)
    expect(rows[0].querySelector('.pg-t').textContent).toContain('Название страницы')
    expect(rows[0].querySelector('.language-stub')).not.toBeNull()
    expect(rows[0].querySelector('#pubBtn').textContent).toContain(t('editor.publish'))
    // the badge of the number of changes sits on the button, it is not a button of its own
    expect(rows[0].querySelector('#pubBtn .p-badge').textContent).toBe('1')
    // «⋯» and undo are NOT on the first row (the old assertion: no icon button in .ed-r); they are on the second
    expect(rows[0].querySelector('.ed-r [aria-haspopup=menu]')).toBeNull()
    expect(rows[0].querySelector(`[aria-label="${t('editor.undo')}"]`)).toBeNull()
    expect(rows[1].querySelector(`[aria-label="${t('editor.more_label')}"]`)).not.toBeNull()
    expect(rows[1].querySelector(`[aria-label="${t('editor.undo')}"]`)).not.toBeNull()
    expect(rows[1].querySelector('[role=group][aria-label]')).not.toBeNull()
  })

  it('shows the state of the page as a colored dot with a name and a tooltip, not as a word that takes the width of the page name (D4)', async () => {
    vp.phone = true
    setLanguages({ main: 'ru', list: [{ code: 'ru' }] }) // one language: no language select, the dot is the only mark of the state
    const root = await mount(editor({ status: 'published' }))
    const first = root.querySelectorAll('.p-toolbar')[0]
    const dot = first.querySelector('.pg-t .st-dot')
    expect(dot).not.toBeNull()
    expect(dot.getAttribute('role')).toBe('img')
    expect(dot.getAttribute('aria-label')).toBe(t('editor.state_published'))
    expect(dot.getAttribute('data-state')).toBe('published')
    expect(first.querySelector('.pg-t').textContent.trim()).toBe('Название страницы') // the name is alone in the row: no «Опубликована» next to it
    expect(first.querySelector('.pg-sw').getAttribute('aria-label')).toContain(t('editor.state_published')) // the button names the state for a screen reader too
    expect(first.querySelector('.pg-sub')).toBeNull()
  })

  it('the dot follows the save state while it is busy, and the draft and the awaiting states', async () => {
    vp.phone = true
    setLanguages({ main: 'ru', list: [{ code: 'ru' }] })
    for (const [extra, state] of [[{ status: 'draft' }, 'draft'], [{ status: 'published', save: 'busy' }, 'busy'], [{ status: 'draft', awaiting: { by: 'A' } }, 'awaiting']]) {
      const root = await mount(editor(extra))
      expect(root.querySelector('.pg-t .st-dot').getAttribute('data-state')).toBe(state)
      mounted.unmount(); mounted = null; document.body.innerHTML = ''
    }
  })

  it('a multilingual site has no .st-dot for the state (the .ls-dot of the language select says it); a save in progress or failed still gets it (D4)', async () => {
    vp.phone = true // beforeEach: two languages
    let root = await mount(editor({ status: 'published' }))
    expect(root.querySelector('.st-dot')).toBeNull()
    expect(root.querySelector('.pg-sw').getAttribute('aria-label')).toContain(t('editor.state_published')) // the state stays in the aria-label of the name button
    mounted.unmount(); mounted = null; document.body.innerHTML = ''
    root = await mount(editor({ status: 'published', save: 'error' }))
    expect(root.querySelector('.st-dot').getAttribute('data-state')).toBe('error')
  })

  it('the .st-dot palette is the one of .ls-dot: published green, changes magenta, draft a magenta ring', () => {
    const css = readFileSync('src/components/editor/EditorTopBar.vue', 'utf8')
    expect(css).toMatch(/\.st-dot\[data-state="changed"\] \{ background: var\(--mag\)/)
    expect(css).toMatch(/\.st-dot\[data-state="draft"\] \{[^}]*border: 1\.5px solid var\(--mag\)/)
    expect(css).toMatch(/\.st-dot \{[^}]*background: var\(--green\)/)
  })

  it('the page name wraps to two lines on a phone (the second line is free) and is one line with an ellipsis from 768 px (D4)', () => {
    const css = readFileSync('src/components/editor/EditorTopBar.vue', 'utf8')
    const base = css.match(/\n\.pg-t b \{([^}]*)\}/)[1]
    expect(base).toContain('white-space: normal')
    expect(base).toContain('-webkit-line-clamp: 2')
    expect(base).toContain('overflow: hidden')
    expect(base).toContain('word-break: break-word')
    expect(css).toMatch(/@media \(min-width: 768px\) \{\s*\.pg-t b \{[^}]*white-space: nowrap/)
  })

  it('the switch «Форма | Предпросмотр» is two toggle buttons with aria-pressed, and picking the picked one again sends nothing', async () => {
    vp.phone = true
    const root = await mount(editor())
    const [form, preview] = [...root.querySelectorAll('.ed-sub .p-togglebutton')]
    expect(form.getAttribute('aria-pressed')).toBe('true')
    expect(preview.getAttribute('aria-pressed')).toBe('false')
    form.click()
    await settle()
    expect(ui.setPane).not.toHaveBeenCalled()
    preview.click()
    await settle()
    expect(ui.setPane).toHaveBeenCalledWith('preview')
  })

  it('has the «Настройки страницы» icon on the second row (one touch), next to undo / redo and «⋯»', async () => {
    vp.phone = true
    const root = await mount(editor())
    const rows = root.querySelectorAll('.p-toolbar')
    const settings = rows[1].querySelector('#settingsBtn')
    expect(settings).not.toBeNull()
    expect(rows[0].querySelector('#settingsBtn')).toBeNull()
    expect(settings.getAttribute('aria-label')).toBe(t('editor.settings_title'))
    settings.click()
    expect(ui.openSettings).toHaveBeenCalledTimes(1)
  })

  it('a read-only page has no settings icon on the second row', async () => {
    vp.phone = true
    const root = await mount(editor({ readOnly: true }))
    expect(root.querySelector('#settingsBtn')).toBeNull()
  })

  it('the pane switch shows icons only: each toggle is named by its text, cut out visually by .sr (not display:none), and has a tooltip (real DOM)', async () => {
    vp.phone = true
    const root = await mount(editor())
    const toggles = [...root.querySelectorAll('.ed-sub .p-togglebutton')]
    // the accessible name of a button without aria-label is its text content: the label, and nothing else (SPEC 13 А9: no aria-label per option in SelectButton 4.5.5)
    expect(toggles.map((b) => b.getAttribute('aria-label') ?? b.textContent.trim())).toEqual([t('editor.pane_form'), t('editor.preview')])
    const tx = toggles.map((b) => b.querySelector('.ed-pane-tx'))
    expect(tx.map((x) => x.textContent)).toEqual([t('editor.pane_form'), t('editor.preview')])
    expect(tx.every((x) => x.classList.contains('sr'))).toBe(true)
    expect(fsCss('base.css')).toMatch(/\.sr\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\)/) // the visually hidden class, not display:none
    expect(toggles.every((b) => b.querySelector('.ed-pane-o > .ic'))).toBe(true) // the icon is what shows
    expect(root.querySelector('.ed-sub .p-togglebutton-label')).toBeNull() // the #option slot has no label element: rules on it would be dead
    // v-tooltip on each toggle's content: a hover shows the name (a touch screen has none: tip() turns it off)
    vp.touch = false
    const o = toggles[1].querySelector('.ed-pane-o')
    o.dispatchEvent(new MouseEvent('mouseenter'))
    await new Promise((r) => setTimeout(r, 450))
    await settle()
    expect([...document.querySelectorAll('.p-tooltip')].map((x) => x.textContent.trim())).toContain(t('editor.preview'))
    o.dispatchEvent(new MouseEvent('mouseleave'))
  })

  it('the second row fits 320 px by its CSS rules: 44 px buttons, the old segmented padding of responsive.css overridden, no dead duplicate gap', async () => {
    const css = fsCss('prime.css')
    const e4 = css.slice(css.indexOf('/* Э4'))
    expect(e4).toMatch(/\.ed-sub \.p-togglebutton-content\{min-width:0;max-width:100%\}/)
    expect(e4).toMatch(/\.ed-sub \.ed-pane\{flex:1 1 0;min-width:0\}/)
    // undo, redo, settings, «⋯»: 44 x 44 (was 40 px wide); 4 x 44 = 176 of 304 px, 124 px left for the switch of icons
    expect(e4).toMatch(/\.ed-sub-r \.ed-ib\{flex:none;width:44px;min-width:44px;height:44px;padding:0\}/)
    expect(e4).not.toMatch(/\.ed-ib\{width:40px/)
    // responsive.css still gives `.ed-pane button` padding 0 8px and gap 5px (kept, SPEC: global rules are not removed); the Э4 block outweighs it
    expect(fsCss('responsive.css')).toMatch(/\.ed-pane button\{[^}]*padding:0 8px[^}]*gap:5px/)
    expect(e4).toMatch(/\.ed-sub \.ed-pane \.p-togglebutton\{height:44px;padding:4px;gap:0\}/)
    // one gap for the row (4 px of `.ed-top .p-toolbar`), not two rules of which one is dead
    expect(e4.match(/\.ed-top \.p-toolbar\.ed-sub\{[^}]*gap:/g)).toBeNull()
  })

  it('a version that does not exist yet shows only the left part: back, name, language and the «нет перевода» tag', async () => {
    vp.phone = true
    const root = await mount(editor({ page: null }))
    expect(root.querySelectorAll('.p-toolbar')).toHaveLength(1)
    expect(root.querySelector('#pubBtn')).toBeNull()
    expect(root.querySelector('.p-tag').textContent).toContain(t('editor.no_translation'))
  })
})

describe('desktop', () => {
  it('from 768 px the panes are side by side: no «Форма | Предпросмотр» switch, and the view switch keeps its text labels (not .sr)', async () => {
    const root = await mount(editor())
    expect(root.querySelector('.ed-sub')).toBeNull()
    expect(root.querySelector('.ed-pane-tx')).toBeNull()
    const labels = [...root.querySelectorAll('.dev-sw .dev-t')]
    expect(labels.map((x) => x.textContent)).toEqual([t('editor.device_desktop'), t('editor.device_phone')])
    expect(labels.some((x) => x.classList.contains('sr'))).toBe(false)
  })

  it('has one Toolbar with the «Настройки страницы» icon one click away, and the device switch never lets go of its choice', async () => {
    const root = await mount(editor())
    expect(root.querySelectorAll('.p-toolbar')).toHaveLength(1)
    const settings = root.querySelector('#settingsBtn')
    expect(settings.getAttribute('aria-label')).toBe(t('editor.settings_title'))
    settings.click()
    expect(ui.openSettings).toHaveBeenCalledTimes(1)
    const [desktop, phone] = [...root.querySelectorAll('.dev-sw .p-togglebutton')]
    expect(desktop.getAttribute('aria-pressed')).toBe('true')
    desktop.click()
    await settle()
    expect(ui.setDevice).not.toHaveBeenCalled()
    expect(desktop.getAttribute('aria-pressed')).toBe('true') // allowEmpty is off: a second click does not clear the choice
    phone.click()
    await settle()
    expect(ui.setDevice).toHaveBeenCalledWith('phone')
  })

  it('keeps the ids the focus helpers of the editor look for on the root buttons: #pubBtn, #undoBtn, #redoBtn, #sbBtn', async () => {
    const root = await mount(editor())
    for (const id of ['pubBtn', 'undoBtn', 'redoBtn', 'sbBtn']) expect(root.querySelector(`button#${id}`), id).not.toBeNull()
    expect(root.querySelector('#redoBtn').disabled).toBe(true)
    expect(root.querySelector('#undoBtn').disabled).toBe(false)
  })

  it('shows the reason of a disabled publish button on its wrapper (a disabled button gets no tooltip) and the number of changes on the button', async () => {
    const root = await mount(editor({ canPublish: false, awaiting: { by: 'Анна', at: 1 } }))
    const pub = root.querySelector('#pubBtn')
    expect(pub.disabled).toBe(true)
    expect(pub.closest('.ed-pubw')).not.toBeNull()
    expect(pub.querySelector('.p-badge')).toBeNull() // nothing to send while it waits
  })
})
