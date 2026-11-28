// @vitest-environment jsdom
// SPEC 6.7: a plugin written as a site writes it (fixtures/samplePlugin.js: no imports, only window.ITK) against the real admin: registers, draws, opens a Dialog,
// calls ITK.toast and ITK.confirm, and answers Escape by SPEC 7.1 in two nested cases.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { h, provide, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import EditorTopBar from '@/components/editor/EditorTopBar.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from '@/components/editor/editorState.js'
import PluginDialogHost from '@/components/ui/PluginDialogHost.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { installPlugins } from './registry.js'
import { pluginAction, pluginEditorActions, pluginField, pluginPanel, pluginWidgets, resetPlugins } from './state.js'
import { makeLower, mountRender, pressEscape, resetAll, settle } from '@/test/overlayKit.js'
import { resetConfirm } from '@/components/ui/useConfirm.js'

let mounted
beforeAll(async () => {
  window.ITK = { plugins: [], registerPlugin() {} }
  await installPlugins()
  await window.ITK.loadUi() // the shell does this before the first script when the page has plugins
  await import('./fixtures/samplePlugin.js')
})
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
afterAll(() => { resetPlugins(); delete window.ITK })

const click = (selector) => document.querySelector(selector).click()
const dialogs = () => document.querySelectorAll('.p-dialog')

async function mountEditor() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  await router.push('/pages/p1')
  mounted = await mountWithPrimeVue({
    setup() {
      provide(EDITOR_KEY, {
        page: { title: 'Front page' }, pageId: 'p1', pageTitle: 'Front page', locale: 'en',
        locales: {}, pages: [], changes: [], errors: [], sections: [], save: 'saved',
        status: 'draft', pane: 'form', device: 'desktop', canPublish: true, flushAll: async () => {},
      })
      provide(EDITOR_UI_KEY, {})
      return () => [h(EditorTopBar), h(PluginDialogHost)]
    },
  }, { global: { router }, overlays: true })
}

describe('the editor action of a site plugin', () => {
  it('opens its dialog from the button and receives the submitted value', async () => {
    await mountEditor()
    const label = pluginEditorActions().find((action) => action.name === 'sample').label
    click(`button[aria-label="${label}"]`)
    await vi.waitFor(() => expect(document.querySelector('.itk-plugin-dialog input')?.value).toBe('Front page'))
    const input = document.querySelector('.itk-plugin-dialog input')
    input.value = 'Updated title'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    click('.itk-plugin-dialog button[type="submit"]')
    await vi.waitFor(() => expect(document.querySelector('.p-toast')?.textContent).toContain('Updated title'))
  })
})

it('does not read Vue internals from production admin source', () => {
  const files = readdirSync('src', { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && /\.(?:[cm]?[jt]sx?|vue)$/.test(file.name) && !file.name.includes('.test.'))
    .map((file) => join(file.parentPath, file.name))
  expect(files.filter((file) => readFileSync(file, 'utf8').includes('__vue_app__'))).toEqual([])
})

describe('the fixture plugin registers every kind of extension', () => {
  it('panels, fields, actions with a modal, widgets and editor actions are found by the screens', () => {
    expect(pluginPanel('sample')).toBeTruthy()
    expect(pluginPanel('nested')).toBeTruthy()
    expect(pluginField('sample-text')?.cell(5)).toBe('5')
    expect(pluginAction('sample', 'go')?.modal).toBeTruthy()
    expect(pluginWidgets().map((w) => w.name)).toEqual(['sample'])
    expect(pluginEditorActions().map((a) => [a.name, a.icon])).toEqual([['sample', 'check']])
  })
})

describe('the panel of the plugin', () => {
  it('draws a Card and a Button, opens a Dialog with a FieldShell and an InputText', async () => {
    mounted = await mountRender(() => h(pluginPanel('sample')))
    expect(document.querySelector('.p-card')).toBeTruthy()
    expect(dialogs()).toHaveLength(0)
    click('.sample-open')
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(document.querySelector('.p-dialog input#sample_name')).toBeTruthy()
    expect(document.querySelector('.p-dialog label[for="sample_name"]')?.textContent).toContain('Name')
  })

  it('draws a widget with a Card and the field with an InputText', async () => {
    const Widget = pluginWidgets()[0].component
    const Field = pluginField('sample-text')
    mounted = await mountRender(() => [h(Widget, { locale: 'en' }), h(Field, { field: { k: 'a', t: 'sample-text', label: 'Sample label' }, path: 'a', modelValue: 'x' })])
    expect(document.querySelector('.p-card')?.textContent).toContain('Sample widget')
    expect(document.querySelector('input#f_a')?.value).toBe('x')
  })

  it('ITK.toast.show puts a toast on the page and ITK.confirm answers a Promise that the buttons settle', async () => {
    mounted = await mountRender(() => h(pluginPanel('sample')))
    window.ITK.toast.show('Saved')
    await settle()
    expect(document.querySelector('.p-toast')?.textContent).toContain('Saved')
    const answer = window.ITK.confirm({ title: 'Sure?', message: 'Delete it?' })
    expect(answer).toBeInstanceOf(Promise)
    await settle()
    expect(document.querySelector('.p-confirmdialog')).toBeTruthy()
    document.querySelector('.p-confirmdialog .p-confirmdialog-accept-button, .p-confirmdialog button')?.click()
    await settle()
    expect(typeof (await Promise.race([answer, new Promise((resolve) => setTimeout(() => resolve('pending'), 500))]))).toBe('boolean')
    resetConfirm()
  })
})

describe('Escape (SPEC 7.1) over layers of a plugin', () => {
  it('a Dialog of the plugin over a Drawer of the core: one Escape closes only the Dialog', async () => {
    const drawer = { open: ref(true) }
    const Core = makeLower('drawer', drawer)
    mounted = await mountRender(() => [h(Core), h(pluginPanel('sample'))])
    click('.sample-open')
    await settle()
    expect(dialogs()).toHaveLength(1)
    pressEscape()
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(drawer.open.value).toBe(true)
    expect(document.querySelector('.p-drawer')).toBeTruthy()
  })

  it('a Dialog inside a Drawer of the plugin, both with useLayer: two Escapes close two layers, the top one first', async () => {
    mounted = await mountRender(() => h(pluginPanel('nested')))
    click('.nested-open')
    await settle()
    click('.nested-ask')
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(document.querySelector('.p-drawer')).toBeTruthy()
    pressEscape()
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(document.querySelector('.p-drawer')).toBeTruthy()
    pressEscape()
    await settle()
    expect(document.querySelector('.p-drawer')).toBeFalsy()
  })
})
