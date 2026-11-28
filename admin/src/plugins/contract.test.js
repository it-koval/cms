// @vitest-environment jsdom
// The contract window.ITK 2.1. The keys of ITK.ui equal the list in types/itk.d.ts and the table of the README; the components are the very objects of PrimeVue;
// the removed ones are gone; toast and confirm keep their shape; loadUi() answers one object; uiKit.js is not in the static graph of start.js (read from the manifest of the build of the same run).
import { existsSync, readFileSync } from 'node:fs'
import process from 'node:process'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import Button from 'primevue/button'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import { h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import PluginDialogHost from '@/components/ui/PluginDialogHost.vue'
import { initI18n } from '@/i18n/index.js'
import { mountWithPrimeVue, resetOverlays } from '@/test/mountWithPrimeVue.js'
import { analyze } from '../../scripts/bundle-size.mjs'
import { installPlugins } from './registry.js'
import { ITK_VERSION } from './state.js'

// the tests of the admin run with the folder admin/ as the current one
const read = (rel) => readFileSync(`${process.cwd()}/${rel}`, 'utf8')
const itkDts = () => read('types/itk.d.ts')
const readme = () => read('src/README.md')
const readmeRu = () => read('src/README.ru.md')

/** The keys of `interface ItkUi` in itk.d.ts. */
function keysOfDts(text) {
  const body = /export interface ItkUi \{([\s\S]*?)\n\}/.exec(text)[1]
  return [...body.matchAll(/^ {2}([A-Za-z]+)(?:\??:|\()/gm)].map((m) => m[1]).sort()
}
/** The keys of the table of ITK.ui in a README: the first column of the block between the two markers, every name in backticks. */
function keysOfReadme(text) {
  const block = /<!-- itk-ui:start -->([\s\S]*?)<!-- itk-ui:end -->/.exec(text)[1]
  return [...block.matchAll(/`([A-Za-z]+)`/g)].map((m) => m[1]).sort()
}

let UI
beforeAll(async () => {
  window.ITK = { plugins: [], registerPlugin() {} }
  await installPlugins()
  UI = await window.ITK.loadUi()
})

describe('window.ITK.ui', () => {
  it('has the keys that itk.d.ts lists, and the README tables (English and Russian) list the same', () => {
    const keys = Object.keys(UI).sort()
    expect(keys).toEqual(keysOfDts(itkDts()))
    expect(keysOfReadme(readme())).toEqual(keys)
    expect(keysOfReadme(readmeRu())).toEqual(keys)
  })

  it('hands out the very modules of PrimeVue, not copies', () => {
    expect(UI.Button).toBe(Button)
    expect(UI.Dialog).toBe(Dialog)
    expect(UI.DataTable).toBe(DataTable)
    expect(Object.isFrozen(UI)).toBe(true)
  })

  it('has no Modal, ConfirmDialog, Toast or the old Popover/Drawer of the core, and has the helpers', () => {
    for (const gone of ['Modal', 'ConfirmDialog', 'Toast']) expect(gone in UI).toBe(false)
    for (const kept of ['useLayer', 'fieldProps', 'fieldEmits', 'fieldAria', 'fieldPt', 'domId', 'Tooltip', 'Icon', 'FieldShell', 'SortableTree', 'KanbanBoard']) expect(kept in UI).toBe(true)
    expect(UI.Drawer.name).toBe('Drawer')
    expect(UI.Popover.name).toBe('Popover')
    expect(typeof UI.Tooltip).toBe('object')
    expect(typeof UI.useLayer).toBe('function')
  })
})

describe('window.ITK', () => {
  it('is version 2.1.0 (the same as itk.d.ts says)', () => {
    expect(window.ITK.version).toBe('2.1.0')
    expect(ITK_VERSION).toBe('2.1.0')
    expect(itkDts()).toContain('Version 2.1.0')
  })

  it('installs openDialog before the host is available', async () => {
    expect(typeof window.ITK.openDialog).toBe('function')
    await expect(window.ITK.openDialog({ render: () => null }, { title: 'Test' })).rejects.toMatchObject({ code: 'HOST_UNAVAILABLE' })
  })

  it('declares openDialog as required and reserves the dialog prop for its controls', () => {
    const declaration = itkDts()
    const options = /export interface ItkDialogOptions[^\n]*\{([\s\S]*?)\n\}/.exec(declaration)[1]
    const api = /export interface ItkApi \{([\s\S]*?)\n\}/.exec(declaration)[1]
    expect(options).toMatch(/^ {2}props\?: P & \{ dialog\?: never \}$/m)
    expect(api).toMatch(/^ {2}openDialog</m)
  })

  it('uses guillemets around dialog option names in Kazakh', async () => {
    await initI18n('kk')
    try {
      expect(window.ITK.i18n.t('core.dialog_err_invalid_options', { option: 'title' })).toContain('«title»')
    } finally {
      await initI18n('ru')
    }
  })

  it('loads the kit and frame internally even when a plugin replaces ITK.loadUi', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { render: () => null } }],
    })
    await router.push('/')
    const mounted = await mountWithPrimeVue(PluginDialogHost, { global: { router } })
    const publicLoader = window.ITK.loadUi
    const replacement = vi.fn().mockRejectedValue(new Error('Plugin replaced the public loader'))
    window.ITK.loadUi = replacement
    const answer = window.ITK.openDialog({
      props: ['dialog'],
      setup: ({ dialog }) => () => h('button', { 'data-finish-dialog': '', onClick: () => dialog.resolve(5) }, 'Finish'),
    }, { title: 'Internal loading' })
    answer.catch(() => {})
    try {
      const finish = await vi.waitFor(() => {
        const button = document.querySelector('[role="dialog"] [data-finish-dialog]')
        expect(button).toBeTruthy()
        return button
      }, { timeout: 3000 })
      finish.click()
      await expect(answer).resolves.toEqual({ status: 'resolved', value: 5 })
      expect(replacement).not.toHaveBeenCalled()
    } finally {
      window.ITK.loadUi = publicLoader
      mounted.unmount()
      await resetOverlays()
    }
  })

  it('keeps ITK.toast (show, error, dismiss) and ITK.confirm (answers a Promise)', () => {
    expect(['show', 'error', 'dismiss'].every((m) => typeof window.ITK.toast[m] === 'function')).toBe(true)
    expect(typeof window.ITK.confirm).toBe('function')
    const answer = window.ITK.confirm({ title: 'x' })
    expect(answer).toBeInstanceOf(Promise)
    return import('@/components/ui/useConfirm.js').then(({ resetConfirm }) => { resetConfirm(); return expect(answer).resolves.toBe(false) })
  })

  it('loadUi() answers the same object every time, and it is ITK.ui', async () => {
    expect(await window.ITK.loadUi()).toBe(UI)
    expect(window.ITK.loadUi()).toBe(window.ITK.loadUi())
    expect(window.ITK.ui).toBe(UI)
  })
})

describe('the build of this run', () => {
  const manifestFile = `${process.cwd()}/../packages/cms/public/admin/.vite/manifest.json`

  it.skipIf(!existsSync(manifestFile))('keeps uiKit and the plugin dialog frame out of the first screen without plugins', () => {
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
    // a chunk that Rollup names after a shared module has no `src`: it is found by its name, as scripts/bundle-size.mjs does
    const keyOf = (src, name) => Object.keys(manifest).find((k) => manifest[k].src === src || k === src) ?? Object.keys(manifest).find((k) => manifest[k].name === name && !manifest[k].file.endsWith('.css'))
    const start = keyOf('src/start.js', 'start')
    const uiKit = keyOf('src/plugins/uiKit.js', 'uiKit')
    const frame = keyOf('src/components/ui/PluginDialogFrame.vue', 'PluginDialogFrame')
    expect(start).toBeTruthy()
    expect(uiKit).toBeTruthy()
    expect(frame).toBeTruthy()
    const { first, missing } = analyze(manifest)
    expect(missing).toEqual([])
    expect(first).not.toContain(manifest[uiKit].file)
    expect(first).not.toContain(manifest[frame].file)
    expect((manifest[start].dynamicImports ?? []).includes(uiKit)).toBe(true)
  })
})
