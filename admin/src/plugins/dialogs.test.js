// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import PluginDialogFrame from '@/components/ui/PluginDialogFrame.vue'
import PluginDialogHost from '@/components/ui/PluginDialogHost.vue'
import { initI18n } from '@/i18n/index.js'
import { app } from '@/stores/app.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll } from '@/test/overlayKit.js'
import { ItkDialogError, openDialog, resetDialogs, setUiLoader } from './dialogs.js'

const Content = () => null
const options = { title: 'Pick an item' }
const ui = { Button, Dialog }
const loaded = () => [ui, { default: PluginDialogFrame }]
const windows = () => [...document.querySelectorAll('.itk-plugin-dialog')]

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

function withControls(capture, render = () => null) {
  return {
    props: ['dialog', 'itemId'],
    setup(props) {
      capture(props.dialog)
      return () => render(props)
    },
  }
}

async function settle() {
  await nextTick()
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

async function show(title = options.title) {
  const find = () => windows().find((element) => element.querySelector('.p-dialog-title')?.textContent === title)
  await vi.waitFor(() => expect(find()).toBeTruthy())
  await settle()
  return find()
}

describe('openDialog', () => {
  let loadUi, report, router, mounted
  beforeAll(() => initI18n('en'))
  beforeEach(async () => {
    loadUi = vi.fn().mockResolvedValue(loaded())
    report = vi.spyOn(console, 'error').mockImplementation(() => {})
    window.ITK = { loadUi: vi.fn(() => { throw new Error('Public loader must not be called') }) }
    setUiLoader(loadUi)
    router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/items/:id', component: { render: Content } }],
    })
    await router.push('/items/one')
    mounted = await mountWithPrimeVue(PluginDialogHost, { global: { router } })
  })
  afterEach(async () => {
    mounted?.unmount()
    resetDialogs()
    await resetAll()
    delete window.ITK
    report.mockRestore()
    vi.restoreAllMocks()
  })

  it.each([false, 0, null, undefined, { id: 'picked' }])('passes props and resolves the result %s as given', async (value) => {
    let controls
    const component = withControls((dialog) => { controls = dialog }, (props) => h('p', props.itemId))
    const answer = openDialog(component, { ...options, props: { itemId: 'one' } })
    const dialog = await show()
    expect(dialog.querySelector('.p-dialog-content').textContent).toBe('one')
    controls.setBusy(true)
    controls.resolve(value)
    expect(controls.signal.aborted).toBe(true)
    await expect(answer).resolves.toEqual({ status: 'resolved', value })
    expect(dialog.isConnected).toBe(false)
  })

  it('reuses the same promise while waiting, showing, and closing, then releases the key', async () => {
    const load = deferred()
    loadUi.mockReturnValueOnce(load.promise)
    let controls
    const component = withControls((dialog) => { controls = dialog })
    const keyed = { ...options, key: 'picker' }
    const answer = openDialog(component, keyed)
    const duplicate = () => openDialog(component, { ...keyed, title: 'Ignored title' })
    expect(duplicate()).toBe(answer)
    load.resolve(loaded())
    await show()
    expect(windows()[0].querySelector('.p-dialog-title').textContent).toBe(options.title)
    expect(duplicate()).toBe(answer)
    controls.close()
    expect(duplicate()).toBe(answer)
    const settled = vi.fn()
    answer.then(settled)
    await Promise.resolve()
    expect(settled).not.toHaveBeenCalled()
    await expect(answer).resolves.toEqual({ status: 'cancelled', reason: 'close' })
    const next = duplicate()
    expect(next).not.toBe(answer)
    mounted.unmount()
    mounted = null
    await expect(next).resolves.toEqual({ status: 'cancelled', reason: 'host-unmount' })
  })

  it('shares parallel kit and frame loading across independent dialogs and waits for both', async () => {
    const kit = deferred()
    const frame = deferred()
    const kitLoader = vi.fn(() => kit.promise)
    const frameLoader = vi.fn(() => frame.promise)
    setUiLoader(() => Promise.all([kitLoader(), frameLoader()]))
    const first = openDialog(Content, options)
    const second = openDialog(Content, { title: 'Another item' })
    expect(first).not.toBe(second)
    await vi.waitFor(() => {
      expect(kitLoader).toHaveBeenCalledTimes(1)
      expect(frameLoader).toHaveBeenCalledTimes(1)
    })
    kit.resolve(ui)
    await kit.promise
    await settle()
    expect(windows()).toHaveLength(0)
    frame.resolve({ default: PluginDialogFrame })
    await show('Another item')
    expect(windows()).toHaveLength(2)
    mounted.unmount()
    mounted = null
    await Promise.all([first, second])
  })

  it('uses the injected loader and keeps a successful kit and frame for later dialogs', async () => {
    const first = openDialog(Content, options)
    await show()
    pressEscape()
    await first
    const second = openDialog(Content, options)
    await show()
    expect(loadUi).toHaveBeenCalledTimes(1)
    expect(window.ITK.loadUi).not.toHaveBeenCalled()
    pressEscape()
    await second
  })

  it.each(['kit', 'frame'])('retries a failed %s dependency together with the other dependency', async (failed) => {
    const cause = new Error(`Lost ${failed} chunk`)
    const kitLoader = vi.fn().mockResolvedValue(ui)
    const frameLoader = vi.fn().mockResolvedValue({ default: PluginDialogFrame })
    ;(failed === 'kit' ? kitLoader : frameLoader).mockRejectedValueOnce(cause)
    setUiLoader(() => Promise.all([kitLoader(), frameLoader()]))
    await expect(openDialog(Content, options)).rejects.toMatchObject({ name: 'ItkDialogError', code: 'UI_LOAD_FAILED', cause })
    const answer = openDialog(Content, options)
    await show()
    expect(kitLoader).toHaveBeenCalledTimes(2)
    expect(frameLoader).toHaveBeenCalledTimes(2)
    pressEscape()
    await answer
  })

  it('rejects without a mounted host and never opens the old request when one mounts', async () => {
    mounted.unmount()
    mounted = null
    await expect(openDialog(Content, options)).rejects.toMatchObject({ code: 'HOST_UNAVAILABLE' })
    mounted = await mountWithPrimeVue(PluginDialogHost, { global: { router } })
    await settle()
    expect(loadUi).not.toHaveBeenCalled()
    expect(windows()).toHaveLength(0)
  })

  it.each([
    [Content, {}, 'INVALID_OPTIONS'],
    [null, options, 'INVALID_COMPONENT'],
    [null, {}, 'INVALID_OPTIONS'],
  ])('validates input before checking host availability (%s, %j, %s)', async (component, invalid, code) => {
    mounted.unmount()
    mounted = null
    await expect(openDialog(component, invalid)).rejects.toMatchObject({ code })
    expect(loadUi).not.toHaveBeenCalled()
  })

  it('rejects bad components and options without disturbing an existing dialog', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const answer = openDialog(Content, options)
    const dialog = await show()
    for (const invalid of [null, undefined, '', 'div', {}, h('div'), { template: '<p>Item</p>' }]) {
      await expect(openDialog(invalid, options)).rejects.toMatchObject({ code: 'INVALID_COMPONENT' })
    }
    for (const invalid of [undefined, {}, { title: ' ' }, { ...options, key: '' }, { ...options, props: { dialog: undefined } }]) {
      await expect(openDialog(Content, invalid)).rejects.toMatchObject({ code: 'INVALID_OPTIONS' })
    }
    expect(windows()).toEqual([dialog])
    pressEscape()
    await expect(answer).resolves.toEqual({ status: 'cancelled', reason: 'escape' })
  })

  it.each([
    [undefined, 'options'], [{}, 'title'], [{ title: ' ' }, 'title'],
    [{ ...options, key: '' }, 'key'], [{ ...options, props: [] }, 'props'],
    [{ ...options, props: { dialog: undefined } }, 'props.dialog'],
    [{ ...options, initialFocus: 1 }, 'initialFocus'], [{ ...options, trigger: {} }, 'trigger'],
    [{ ...options, submitLabel: 1 }, 'submitLabel'],
  ])('names the invalid option in an ItkDialogError for %j', async (invalid, option) => {
    const error = await openDialog(Content, invalid).catch((error) => error)
    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(ItkDialogError)
    expect(error).toMatchObject({ name: 'ItkDialogError', code: 'INVALID_OPTIONS' })
    expect(error.message).toContain(`“${option}”`)
    expect(error.message).not.toContain('{option}')
  })

  it.each(['en', 'ru', 'kk'])('substitutes option and component details in %s error messages', async (language) => {
    await initI18n(language)
    try {
      const invalid = await openDialog(Content, { ...options, props: { dialog: null } }).catch((error) => error)
      const component = await openDialog(h('div'), options).catch((error) => error)
      expect(invalid.message).toContain('props.dialog')
      expect(component.message).toContain('VNode')
      expect(invalid.message + component.message).not.toMatch(/\{(?:option|detail)\}/)
    } finally {
      await initI18n('en')
    }
  })

  it('rejects with the load error as cause, then allows a retry', async () => {
    const cause = new Error('Lost chunk')
    loadUi.mockRejectedValueOnce(cause)
    await expect(openDialog(Content, options)).rejects.toMatchObject({ code: 'UI_LOAD_FAILED', cause })
    expect(report).toHaveBeenCalledWith(cause)
    const answer = openDialog(Content, options)
    await show()
    pressEscape()
    await expect(answer).resolves.toEqual({ status: 'cancelled', reason: 'escape' })
    expect(loadUi).toHaveBeenCalledTimes(2)
  })

  it('keeps a dialog on an aborted navigation and cancels it on a confirmed query or hash change, even when busy', async () => {
    const removeGuard = router.beforeEach(() => false)
    let controls
    const answer = openDialog(withControls((dialog) => { controls = dialog }), options)
    await show()
    controls.setBusy(true)
    await router.push('/items/one?sort=name')
    expect(controls.signal.aborted).toBe(false)
    removeGuard()
    await router.push('/items/one?sort=name#details')
    expect(controls.signal.aborted).toBe(true)
    controls.resolve('late')
    await expect(answer).resolves.toEqual({ status: 'cancelled', reason: 'route-change' })
    await nextTick()
    expect(windows()).toHaveLength(0)
  })

  it('discards an old request when the UI comes back after navigating away and back', async () => {
    const load = deferred()
    loadUi.mockReturnValueOnce(load.promise)
    const keyed = { ...options, key: 'picker' }
    const old = openDialog(Content, keyed)
    await router.push('/items/two')
    await router.push('/items/one')
    await expect(old).resolves.toEqual({ status: 'cancelled', reason: 'route-change' })
    load.resolve(loaded())
    await load.promise
    await settle()
    expect(windows()).toHaveLength(0)

    let controls
    const answer = openDialog(withControls((dialog) => { controls = dialog }), keyed)
    await show()
    controls.resolve('new')
    await expect(answer).resolves.toEqual({ status: 'resolved', value: 'new' })
    expect(windows()).toHaveLength(0)
  })

  it('cancels old dialogs on a content language change without navigation', async () => {
    let controls
    const answer = openDialog(withControls((dialog) => { controls = dialog }), options)
    await show()
    const previous = app.locale
    try {
      app.locale = previous === 'ru' ? 'en' : 'ru'
      await expect(answer).resolves.toEqual({ status: 'cancelled', reason: 'route-change' })
      expect(controls.signal.aborted).toBe(true)
    } finally {
      app.locale = previous
    }
  })

  it.each(['route-change', 'host-unmount'])('keeps an accepted result when %s removes the leaving dialog', async (reason) => {
    let controls
    const answer = openDialog(withControls((dialog) => { controls = dialog }), options)
    const dialog = await show()
    const settled = vi.fn()
    answer.then(settled)
    controls.resolve(5)
    expect(controls.signal.aborted).toBe(true)
    expect(dialog.isConnected).toBe(true)
    expect(settled).not.toHaveBeenCalled()
    if (reason === 'route-change') await router.push('/items/two')
    else { mounted.unmount(); mounted = null }
    await expect(answer).resolves.toEqual({ status: 'resolved', value: 5 })
    await nextTick()
    expect(dialog.isConnected).toBe(false)
  })

  it('keeps an accepted result when a render error removes the leaving dialog', async () => {
    const broken = ref(false)
    const cause = new Error('Render failed while leaving')
    let controls
    const component = withControls((dialog) => { controls = dialog }, () => {
      if (broken.value) {
        controls.resolve(5)
        throw cause
      }
      return h('input')
    })
    const answer = openDialog(component, options)
    const dialog = await show()
    broken.value = true
    await expect(answer).resolves.toEqual({ status: 'resolved', value: 5 })
    expect(report).toHaveBeenCalledWith(cause)
    expect(dialog.isConnected).toBe(false)
  })
})
