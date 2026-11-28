// @vitest-environment jsdom
// The phone and tablet chrome (SPEC 4.4.5, 4.4.8, 13.4 В9): VersionChoice, LanguageSelect and LangChip on their small-screen rules, and the shell of AppLayout (the rail as a Drawer,
// the content language in the top bar of a phone). jsdom has no layout: the component stylesheets are put into the document and the rules of the 375 px default are read from them;
// the real widths and the desktop media queries are checked in Chromium.
import { h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { parse } from '@vue/compiler-sfc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import VersionChoice from './VersionChoice.vue'
import versionSource from './VersionChoice.vue?raw'
import LanguageSelect from './LanguageSelect.vue'
import languageSource from './LanguageSelect.vue?raw'
import LangChip from './LangChip.vue'
import chipSource from './LangChip.vue?raw'
import AppLayout from '@/layouts/AppLayout.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { setLanguages } from '@/utils/locales.js'
import { vp } from '@/utils/viewport.js'

const mocks = vi.hoisted(() => ({ switchLocale: vi.fn() }))
// LangChip links with the RouterLink the module exports; the shell below needs the real router, so only that export is replaced
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal()),
  RouterLink: { props: ['to'], render() { return h('a', { href: this.to }, this.$slots.default?.()) } },
}))
vi.mock('@/stores/app.js', async () => {
  const { reactive } = await import('vue')
  return {
    app: reactive({ siteInfo: { name: 'Fixture site', domain: 'fixture.test' }, languages: { main: 'ru', list: [] }, locale: 'ru', nav: [], badges: {}, user: { name: 'Anna Fixture', roleName: 'Editor' } }),
    can: () => true,
    anySettings: () => true,
    switchContentLocale: mocks.switchLocale,
  }
})
vi.mock('@/components/notifications/NotificationBell.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/ui/ProfileDialog.vue', () => ({ default: { props: ['open'], render: () => null } }))

vi.setConfig({ testTimeout: 30000 })

const LANGUAGES = [{ code: 'ru', name: 'Русский' }, { code: 'tr', name: 'Türkçe' }]
let mounted
let style
const sheets = (...sources) => sources.flatMap((source) => parse(source).descriptor.styles.map((s) => s.content)).join('\n')
function injectStyles(...sources) {
  style = document.createElement('style')
  style.textContent = ':root { --mag: rgb(200, 0, 100); }' + sheets(...sources)
  document.head.append(style)
  // the mobile default only: the rules of a wider window are dropped
  for (let i = style.sheet.cssRules.length - 1; i >= 0; i--) {
    const rule = style.sheet.cssRules[i]
    if (rule.type !== 4) continue
    const min = /min-width:\s*(\d+)px/.exec(rule.conditionText)
    if (min && Number(min[1]) > 375) style.sheet.deleteRule(i)
  }
}
beforeEach(() => { mocks.switchLocale.mockClear(); setLanguages({ main: 'ru', list: LANGUAGES }) })
afterEach(async () => {
  await settle()
  mounted?.unmount()
  mounted = null
  style?.remove()
  await resetAll()
})

async function mount(component, props, ...sources) {
  injectStyles(...sources)
  mounted = await mountWithPrimeVue(component, { props })
  await settle()
  return mounted.root
}

it('stacks missing-version actions in the mobile default and wraps a continuous address', async () => {
  const address = '/tr/' + 'w'.repeat(240)
  const root = await mount(VersionChoice, { title: 'Создать перевод', options: [{ id: 'copy', label: 'Скопировать', hint: address }, { id: 'blank', label: 'Пустая версия', hint: 'Значения по умолчанию' }] }, versionSource)
  expect(getComputedStyle(root.querySelector('.vc-opts')).gridTemplateColumns).toMatch(/^minmax\(0(?:px)?, 1fr\)$/)
  expect(getComputedStyle(root.querySelector('.vc-o small')).overflowWrap).toBe('anywhere')
  expect(root.textContent).toContain(address)
  expect(root.querySelector('.vc-o').classList.contains('p-button')).toBe(true) // the options are Buttons of PrimeVue that keep the class vc-o
})

it('VersionChoice: a pick emits the id, and while one option is busy every option is disabled', async () => {
  const picked = vi.fn()
  const root = await mount(VersionChoice, { title: 'Создать перевод', options: [{ id: 'copy', label: 'A', hint: '' }, { id: 'blank', label: 'B', hint: '' }], onPick: picked }, versionSource)
  root.querySelectorAll('.vc-o')[1].click()
  expect(picked).toHaveBeenCalledExactlyOnceWith('blank')
  mounted.unmount()
  const busy = await mount(VersionChoice, { title: 'T', options: [{ id: 'copy', label: 'A', hint: '' }, { id: 'blank', label: 'B', hint: '' }], busy: 'copy' }, versionSource)
  const [a, b] = busy.querySelectorAll('.vc-o')
  expect(a.disabled && b.disabled).toBe(true)
  expect(a.getAttribute('aria-busy')).toBe('true')
})

it('uses only the short code in the mobile editor language trigger with the full name available to assistive technology', async () => {
  const root = await mount(LanguageSelect, { variant: 'editor', modelValue: 'tr', label: 'Язык страницы', languages: LANGUAGES, statuses: { tr: 'draft' } }, languageSource)
  const select = root.querySelector('.p-select')
  expect(getComputedStyle(select.querySelector('.ls-nm')).display).toBe('none')
  expect(select.querySelector('[role=combobox]').getAttribute('aria-label')).toContain('Türkçe')
  expect(select.querySelector('.ls-tag').textContent).toBe('TR')
  expect(getComputedStyle(select).height).toBe('44px')
})

describe('LanguageSelect keeps the picked language only when the caller takes it', () => {
  const open = async (root) => { root.querySelector('.p-select').click(); await settle() }
  const rows = () => [...document.querySelectorAll('.p-select-option')]
  const choose = async (row) => { row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); await settle() } // Select picks on mousedown (a tap sends it too)
  const picked = () => rows().find((row) => row.getAttribute('aria-selected') === 'true')?.querySelector('.ls-tag').textContent

  it('picking another language emits it once; picking the same language again emits nothing', async () => {
    const onUpdate = vi.fn()
    const root = await mount(LanguageSelect, { modelValue: 'ru', languages: LANGUAGES, 'onUpdate:modelValue': onUpdate }, languageSource)
    await open(root)
    expect(picked()).toBe('RU')
    await choose(rows()[0]) // the language that is on already
    expect(onUpdate).not.toHaveBeenCalled()
    await open(root)
    await choose(rows()[1])
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith('tr')
  })

  it('a refusal (the prop does not change) puts the list back on the confirmed language', async () => {
    const root = await mount(LanguageSelect, { modelValue: 'ru', languages: LANGUAGES, 'onUpdate:modelValue': () => {} }, languageSource)
    await open(root)
    await choose(rows()[1])
    await open(root)
    expect(picked()).toBe('RU')
    expect(root.querySelector('.ls-tag').textContent).toBe('RU')
  })

  it('the list shows the dot and the word of every status, the chosen row has the mark, and focus() reaches the combobox', async () => {
    const root = await mount(LanguageSelect, { modelValue: 'ru', languages: LANGUAGES, statuses: { ru: 'published', tr: { key: 'changed', count: 2 } } }, languageSource)
    await open(root)
    expect(rows().map((row) => row.querySelector('.ls-st').textContent.trim())).toEqual(['Опубликована', 'Есть правки · 2'])
    expect(rows()[0].querySelector('.ls-ck .ic')).not.toBeNull()
    expect(rows()[1].querySelector('.ls-ck .ic')).toBeNull()
    document.body.focus()
    mounted.vm.focus()
    expect(document.activeElement.getAttribute('role')).toBe('combobox')
  })
})

it('distinguishes a draft by its outlined marker even when the status text is compact', async () => {
  const root = await mount(LangChip, { code: 'tr', state: 'draft', word: 'Черновик', compact: true, to: '/pages/one?lang=tr' }, chipSource)
  const dot = getComputedStyle(root.querySelector('.lc-dot'))
  expect(dot.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(dot.borderStyle).toBe('solid')
  expect(getComputedStyle(root.querySelector('a')).minWidth).toBe('44px')
  expect(getComputedStyle(root.querySelector('a')).minHeight).toBe('44px')
  expect(root.querySelector('a.lc.draft .p-tag')).not.toBeNull() // the link is the root with the classes, the Tag inside draws the chip
})

it('LangChip without a link is a Tag with the classes on the root and the full text for screen readers', async () => {
  const root = await mount(LangChip, { code: 'en', state: 'missing', word: 'Нет перевода' }, chipSource)
  const chip = root.firstElementChild
  expect(chip.classList.contains('p-tag') && chip.classList.contains('lc') && chip.classList.contains('missing')).toBe(true)
  expect(chip.querySelector('.sr').textContent).toBe('English: Нет перевода')
})

/* ---------------- the shell ---------------- */
describe('AppLayout: the rail as a Drawer on a phone and a tablet, the language in the top bar of a phone', () => {
  const nav = [{ key: 'core', group: '', icon: '', order: 1, items: [{ key: 'today', label: 'Сегодня', to: '/', icon: 'doc' }, { key: 'pages', label: 'Страницы', to: '/pages', icon: 'doc', badge: 3 }] }]
  async function shell({ phone = false, compact = phone, languages = LANGUAGES } = {}) {
    const { app } = await import('@/stores/app.js')
    Object.assign(app, { nav, languages: { main: 'ru', list: languages } })
    setLanguages(app.languages)
    Object.assign(vp, { phone, compact, touch: phone })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', name: 'today', component: { render: () => null } }, { path: '/pages', name: 'pages', component: { render: () => null } }] })
    await router.push('/')
    await router.isReady()
    mounted = await mountWithPrimeVue(AppLayout, { overlays: true, global: { router } })
    await settle()
    return { router, root: mounted.root, burger: () => document.querySelector('.appbar-b') }
  }
  const row1 = (rows) => rows[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  const drawer = () => document.querySelector('.p-drawer.itk-rail-drawer')

  it('the burger opens the Drawer with the menu, focus goes to the current item, the page does not scroll', async () => {
    const { burger } = await shell({ phone: true })
    expect(drawer()).toBeNull()
    expect(burger().getAttribute('aria-expanded')).toBe('false')
    burger().focus()
    burger().click()
    await settle()
    expect(drawer()).not.toBeNull()
    expect(burger().getAttribute('aria-expanded')).toBe('true')
    expect(burger().getAttribute('aria-controls')).toBe('rail')
    expect(drawer().querySelector('nav#rail')).not.toBeNull()
    expect(document.activeElement).toBe(drawer().querySelector('a[aria-current=page]'))
    expect(drawer().querySelector('a[aria-current=page]').textContent).toContain('Сегодня')
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true)
    expect(document.querySelector('main').hasAttribute('inert')).toBe(true)
    expect(drawer().querySelector('.p-badge').getAttribute('aria-label')).toBe('3 новых')
  })

  it('Escape closes only the menu, the page unlocks and focus returns to the burger', async () => {
    const { burger } = await shell({ phone: true })
    burger().focus()
    burger().click()
    await settle()
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(drawer()).toBeNull()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
    expect(document.activeElement).toBe(burger())
    expect(burger().getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('main').hasAttribute('inert')).toBe(false)
  })

  it('the close button of the Drawer has its own name, a tap on a link goes there and closes the menu (two touches to a section)', async () => {
    const { burger, router } = await shell({ phone: true })
    burger().click()
    await settle()
    expect(drawer().querySelector('.p-drawer-close-button').getAttribute('aria-label')).toBe('Закрыть меню')
    drawer().querySelector('a[href="/pages"]').click()
    await settle()
    expect(router.currentRoute.value.path).toBe('/pages')
    expect(drawer()).toBeNull()
  })

  it('on a phone with several languages the content language sits in the top bar and not in the menu: two touches switch it', async () => {
    const { burger } = await shell({ phone: true })
    expect(document.querySelector('.appbar .ls')).not.toBeNull()
    burger().click()
    await settle()
    expect(drawer().querySelector('.lang-sw')).toBeNull()
    pressEscape()
    await settle()
    document.querySelector('.appbar .p-select').click() // touch 1: the list
    await settle()
    const rows = [...document.querySelectorAll('.p-select-option')]
    expect(rows.map((row) => row.querySelector('.ls-tag').textContent)).toEqual(['RU', 'TR'])
    row1(rows) // touch 2: the language
    await settle()
    expect(mocks.switchLocale).toHaveBeenCalledExactlyOnceWith('tr')
  })

  it('the window grows to a desktop width while the menu is open: the stale layer does not bring the page lock back after a confirmation', async () => {
    const { burger } = await shell({ phone: true })
    burger().click()
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(true)
    Object.assign(vp, { phone: false, compact: false, touch: false })
    await settle()
    expect(drawer()).toBeNull()
    const { useConfirm } = await import('@/components/ui/useConfirm.js')
    const answer = useConfirm()({ title: 'Sure?', message: 'x' })
    await settle()
    document.querySelectorAll('.p-dialog-footer button')[1].click()
    expect(await answer).toBe(true)
    await settle()
    expect(document.body.classList.contains('p-overflow-hidden')).toBe(false)
  })

  it('a site with one language has no language control anywhere', async () => {
    const { burger } = await shell({ phone: true, languages: [LANGUAGES[0]] })
    burger().click()
    await settle()
    expect(document.querySelector('.ls')).toBeNull()
  })

  it('on a tablet the language stays in the menu, not in the top bar', async () => {
    const { burger } = await shell({ phone: false, compact: true })
    expect(document.querySelector('.appbar .ls')).toBeNull()
    burger().click()
    await settle()
    expect(drawer().querySelector('.lang-sw .ls')).not.toBeNull()
  })

  it('on a desktop the rail is a permanent column: no Drawer, no language in the top bar', async () => {
    await shell({ phone: false, compact: false })
    expect(drawer()).toBeNull()
    expect(document.querySelector('nav#rail.rail')).not.toBeNull()
    expect(document.querySelector('nav#rail .lang-sw .ls')).not.toBeNull()
    expect(document.querySelector('.appbar .ls')).toBeNull()
    expect(document.querySelector('.appbar-b').hasAttribute('aria-controls')).toBe(false)
  })

  it('the top bar is a Toolbar without the role toolbar (a heading line, not a widget)', async () => {
    await shell({ phone: true })
    expect(document.querySelector('.appbar .p-toolbar').getAttribute('role')).toBe('none')
    expect(document.querySelector('.appbar-t').textContent).toBe('Сегодня')
  })
})
