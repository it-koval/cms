// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadPluginScripts } from './scripts.js'

// uiKit.js is replaced by a stub (the real one pulls in every PrimeVue component): `ITK.ui` is set by loadUi() only, so `ITK.ui.marker` tells that the module was loaded
vi.mock('./uiKit.js', () => ({ UI: Object.freeze({ marker: true }) }))

const page = (urls) => {
  const started = []
  return {
    started,
    head: { appendChild: (script) => started.push(script) },
    createElement: () => ({}),
    getElementById: () => (urls ? { content: { querySelectorAll: () => urls.map((url) => ({ getAttribute: () => url })) } } : null),
  }
}

describe('the scripts of plugins', () => {
  it('nothing to do on a page without plugins', async () => {
    await expect(loadPluginScripts(page(null))).resolves.toBeUndefined()
  })

  it('starts them as ordered modules and waits for each, also for one that failed', async () => {
    const p = page(['/a.js', '/b.js'])
    let done = false
    const loading = loadPluginScripts(p).then(() => { done = true })
    expect(p.started.map((s) => [s.src, s.type, s.async])).toEqual([['/a.js', 'module', false], ['/b.js', 'module', false]])
    p.started[0].onload()
    await Promise.resolve()
    expect(done).toBe(false)
    p.started[1].onerror()
    await loading
    expect(done).toBe(true)
  })

  it('a script that does not answer does not hold the admin for ever', async () => {
    await expect(loadPluginScripts(page(['/hangs.js']), 1)).resolves.toBeUndefined()
  })
})

describe('uiKit.js and the plugins of the page (SPEC 6.2)', () => {
  const html = (scripts) => { document.body.innerHTML = scripts.length ? `<template id="itk-plugins">${scripts.map((src) => `<script src="${src}"></script>`).join('')}</template>` : '' }
  let installPlugins
  beforeEach(async () => {
    vi.resetModules()
    window.ITK = { plugins: [], registerPlugin() {} }
    ;({ installPlugins } = await import('./registry.js'))
  })
  afterEach(() => { document.body.innerHTML = ''; delete window.ITK })

  it('without scripts and without a queue uiKit.js is not loaded at all, ITK.ui is not there yet', async () => {
    html([])
    await installPlugins()
    expect(window.ITK.ui).toBeUndefined()
    expect(typeof window.ITK.loadUi).toBe('function')
  })

  it('ITK.loadUi() loads it later, once, and fills ITK.ui', async () => {
    html([])
    await installPlugins()
    const ui = await window.ITK.loadUi()
    expect(await window.ITK.loadUi()).toBe(ui)
    expect(window.ITK.ui).toBe(ui)
  })

  it('with scripts uiKit.js is loaded before the first script starts', async () => {
    html(['/a.js'])
    await installPlugins()
    expect(window.ITK.ui?.marker).toBe(true)
    const seen = []
    const p = page(['/a.js'])
    p.head.appendChild = (script) => seen.push([script.src, window.ITK.ui?.marker])
    await Promise.race([loadPluginScripts(p, 1)])
    expect(seen).toEqual([['/a.js', true]])
  })

  it('a queue of the stub without scripts also loads it, and the queued plugin is registered after that', async () => {
    html([])
    const registered = []
    window.ITK.plugins.push({ panels: { late: { name: 'late', render: () => null } } })
    const state = await import('./state.js')
    state.resetPlugins()
    await installPlugins()
    registered.push(state.pluginPanel('late'))
    expect(window.ITK.ui?.marker).toBe(true)
    expect(registered[0]).toBeTruthy()
  })

  it('a lost uiKit.js chunk does not stop the start: the queued plugin is registered, ITK.ui stays empty and loadUi() may be asked again', async () => {
    html(['/a.js'])
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.doMock('./uiKit.js', () => { throw new Error('chunk lost') })
    window.ITK.plugins.push({ panels: { late: { name: 'late', render: () => null } } })
    const state = await import('./state.js')
    state.resetPlugins()
    await expect(installPlugins()).resolves.toBeUndefined()
    expect(window.ITK.ui).toBeUndefined()
    expect(state.pluginPanel('late')).toBeTruthy()
    expect(error).toHaveBeenCalled()
    vi.doMock('./uiKit.js', () => ({ UI: Object.freeze({ marker: true }) }))
    expect((await window.ITK.loadUi()).marker).toBe(true)
    error.mockRestore()
  })
})
