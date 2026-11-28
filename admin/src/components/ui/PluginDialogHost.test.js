// @vitest-environment jsdom
import { h, inject, nextTick, onMounted, onUnmounted, provide, reactive, ref, resolveDirective, withDirectives } from 'vue'
import { createMemoryHistory, createRouter, RouterView, useRoute } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { afterEach, expect, it, vi } from 'vitest'
import FullPreview from '@/components/editor/FullPreview.vue'
import EditorSidebar from '@/components/editor/EditorSidebar.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from '@/components/editor/editorState.js'
import MediaDrawer from '@/components/media/MediaDrawer.vue'
import { t } from '@/i18n/index.js'
import { openDialog, resetDialogs } from '@/plugins/dialogs.js'
import { installPlugins } from '@/plugins/registry.js'
import { app } from '@/stores/app.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import PluginDialogHost from './PluginDialogHost.vue'

vi.mock('@/components/editor/PreviewFrame.vue', () => ({ default: { render: () => h('div') } }))

const Blank = () => null
const cancel = () => button(t('core.dialog_cancel'))
const cross = () => document.querySelector('.itk-plugin-dialog .p-dialog-close-button')
const button = (label) => [...document.querySelectorAll('.itk-plugin-dialog .p-dialog-footer button')].find((el) => el.textContent.trim() === label)
const mask = () => document.querySelector('.p-dialog-mask:has(.itk-plugin-dialog)')
const hasLock = () => document.body.classList.contains('p-overflow-hidden')
const cancelled = (reason) => ({ status: 'cancelled', reason })
const submitFromField = (form) => form.requestSubmit() // jsdom does not perform the default action of a synthetic Enter key event

let mounted
async function settle() {
  await nextTick()
  // The test theme has no animated styles; Vue still schedules transition hooks across two frames.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

afterEach(async () => {
  await settle()
  mounted?.unmount()
  mounted = null
  resetDialogs()
  await resetAll()
  delete window.ITK
  vi.restoreAllMocks()
})

async function mount(content = () => []) {
  window.ITK = {}
  await installPlugins()
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:screen', component: { render: () => h('div', content()) } }] })
  await router.push('/editor')
  mounted = await mountWithPrimeVue({ render: () => [h(RouterView), h(PluginDialogHost)] }, {
    global: { router, provide: { testDialogContext: 'app context' } },
  })
  return router
}

async function visible(title) {
  const dialog = () => [...document.querySelectorAll('.itk-plugin-dialog')].find((el) => el.querySelector('.p-dialog-title')?.textContent === title)
  await vi.waitFor(() => expect(dialog()).toBeTruthy(), { timeout: 5000 })
  await settle()
  return dialog()
}

function withControls(render, capture) {
  return {
    props: ['dialog'],
    setup({ dialog }) {
      capture?.(dialog)
      return () => render(dialog)
    },
  }
}

function pendingPlugin(render, onReady) {
  const { promise, resolve } = Promise.withResolvers()
  const component = {
    async setup() {
      if (onReady) onMounted(onReady)
      await promise
      return render
    },
  }
  return { component, finishSetup: resolve }
}

it('renders props with app context, configured PrimeVue locale, tooltip and plugin translations', async () => {
  await mount()
  const { ITK } = window
  const labelKey = 'test.dialog_label'
  ITK.i18n.add(ITK.i18n.locale, { [labelKey]: 'Plugin text' })
  const services = vi.fn()
  const component = {
    props: ['dialog', 'item'],
    setup(props) {
      const context = inject('testDialogContext')
      const route = useRoute()
      const tooltip = resolveDirective('tooltip')
      services(useToast(), useConfirm())
      return () => [
        h('p', { id: 'plugin-context' }, `${context}, ${route.path}, ${props.item}`),
        withDirectives(h('button', { id: 'plugin-tooltip' }, ITK.i18n.t(labelKey)), [[tooltip, 'Plugin hint']]),
      ]
    },
  }

  const answer = ITK.openDialog(component, { key: 'details', title: 'Details', props: { item: 'first' } })
  const dialog = await visible('Details')
  expect(ITK.openDialog(component, { key: 'details', title: 'Another title', props: { item: 'second' } })).toBe(answer)
  await nextTick()
  expect(document.querySelectorAll('.itk-plugin-dialog')).toHaveLength(1)
  expect(dialog.querySelector('#plugin-context').textContent).toBe('app context, /editor, first')
  expect(dialog.querySelector('#plugin-tooltip').textContent).toBe('Plugin text')
  expect(dialog.querySelector(`#${dialog.getAttribute('aria-labelledby')}`).textContent).toBe('Details')
  expect(cross().getAttribute('aria-label')).toBe(t('primevue.aria_close'))
  expect(services).toHaveBeenCalledWith(expect.objectContaining({ add: expect.any(Function) }), expect.objectContaining({ require: expect.any(Function) }))
  dialog.querySelector('#plugin-tooltip').dispatchEvent(new MouseEvent('mouseenter'))
  await settle()
  expect(document.querySelector('.p-tooltip')?.textContent).toBe('Plugin hint')
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('connects a reactive footer action to the plugin form and accepts submits from a field', async () => {
  await mount()
  const label = ref('')
  const submitted = vi.fn((event) => event.preventDefault())
  const component = withControls((dialog) => h('form', { id: dialog.formId, onSubmit: submitted }, [h('input')]))
  const answer = openDialog(component, { title: 'Save details', submitLabel: label })
  const dialog = await visible('Save details')
  expect(dialog.querySelector('button[type=submit]')).toBeNull()
  label.value = 'Save'
  await nextTick()

  const form = dialog.querySelector('form')
  expect(button('Save').form).toBe(form)
  button('Save').click()
  form.querySelector('input').focus()
  submitFromField(form)
  expect(submitted).toHaveBeenCalledTimes(2)
  expect(submitted.mock.calls[0][0].submitter).toBe(button('Save'))
  cross().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('aborts immediately on close and settles after the mask and plugin content are gone', async () => {
  await mount()
  let controls
  const unmounted = vi.fn()
  const component = withControls(() => h('input'), (dialog) => { controls = dialog; onUnmounted(unmounted) })
  const answer = openDialog(component, { title: 'Details' })
  await visible('Details')
  const answered = vi.fn(() => { expect(mask()).toBeNull(); expect(unmounted).toHaveBeenCalledOnce() })
  const completion = answer.then(answered)
  controls.close()
  expect(controls.signal.aborted).toBe(true)
  await nextTick()
  expect(answered).not.toHaveBeenCalled()
  await completion
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('can resolve during setup before the dialog starts showing', async () => {
  await mount()
  const component = withControls(() => null, (dialog) => dialog.resolve(false))
  await expect(openDialog(component, { title: 'Fast result' })).resolves.toEqual({ status: 'resolved', value: false })
  await settle()
  expect(mask()).toBeNull()
  expect(hasLock()).toBe(false)
})

it('focuses the chosen field and returns to the explicit trigger after the leave', async () => {
  await mount(() => [h('button', { id: 'opener' }, 'Open'), h('button', { id: 'other' }, 'Other')])
  const trigger = document.querySelector('#opener')
  document.querySelector('#other').focus()
  const answer = openDialog(() => h('input', { id: 'initial' }), { title: 'Details', initialFocus: '#initial', trigger })
  await visible('Details')
  expect(document.activeElement.id).toBe('initial')
  pressEscape()
  await expect(answer).resolves.toEqual(cancelled('escape'))
  expect(document.activeElement).toBe(trigger)
})

it.each(['removed', 'hidden'])('lets a %s opener go and keeps the phone keyboard down for a filled field', async (mode) => {
  vp.phone = true
  await mount(() => [h('div', { id: 'opener-container' }, [h('button', { id: 'opener' }, 'Open')])])
  const trigger = document.querySelector('#opener')
  trigger.focus()
  const answer = openDialog(() => h('input', { id: 'initial', value: 'Already filled' }), { title: 'Mobile details', initialFocus: '#initial' })
  const dialog = await visible('Mobile details')
  expect(document.activeElement).toBe(cross())
  expect(dialog.getAttribute('aria-modal')).toBe('true')
  if (mode === 'removed') trigger.remove()
  else trigger.parentElement.hidden = true
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
  expect(document.activeElement).toBe(document.body)
})

it('safely falls back to the dialog focus for a malformed initial selector', async () => {
  await mount()
  const answer = openDialog(Blank, { title: 'Details', initialFocus: '[' })
  await visible('Details')
  expect(document.activeElement).toBe(cross())
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('applies the touch focus rule to a filled field with autofocus', async () => {
  vp.phone = true
  await mount()
  const answer = openDialog(() => h('input', { autofocus: true, value: 'Already filled' }), { title: 'Mobile details' })
  await visible('Mobile details')
  expect(document.activeElement).toBe(cross())
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it.each([true, false])('falls back to autofocus when the initial selector matches nothing (phone = %s)', async (phone) => {
  vp.phone = phone
  await mount()
  const answer = openDialog(() => h('input', { id: 'fallback', autofocus: true, value: 'Already filled' }), { title: 'Details', initialFocus: '#missing' })
  const dialog = await visible('Details')
  expect(document.activeElement).toBe(phone ? cross() : dialog.querySelector('#fallback'))
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it.each(['hidden', 'disabled'])('falls back to autofocus when initialFocus selects a %s field', async (state) => {
  await mount()
  const answer = openDialog(() => h('div', [
    h('input', { id: 'unavailable-initial', [state]: true }),
    h('input', { id: 'available-fallback', autofocus: true }),
  ]), { title: 'Details', initialFocus: '#unavailable-initial' })
  const dialog = await visible('Details')
  expect(document.activeElement).toBe(dialog.querySelector('#available-fallback'))
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('keeps focus off a filled autofocus field after async setup on a phone', async () => {
  vp.phone = true
  await mount()
  const { component, finishSetup } = pendingPlugin(() => h('input', { id: 'name', autofocus: true, value: 'Already filled' }))
  const answer = openDialog(component, { title: 'Mobile details' })
  const dialog = await visible('Mobile details')
  expect(document.activeElement).toBe(cross())
  finishSetup()
  await vi.waitFor(() => expect(dialog.querySelector('#name')).not.toBeNull())
  expect(document.activeElement).toBe(cross())
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('focuses initialFocus after async setup', async () => {
  await mount()
  const { component, finishSetup } = pendingPlugin(() => h('form', [
    h('input', { id: 'fallback', autofocus: true }),
    h('input', { id: 'name' }),
  ]))
  const answer = openDialog(component, { title: 'Details', initialFocus: '#name' })
  const dialog = await visible('Details')
  expect(dialog.querySelector('form')).toBeNull()
  expect(document.activeElement).toBe(cross())
  finishSetup()
  await vi.waitFor(() => expect(dialog.querySelector('#name')).not.toBeNull())
  expect(document.activeElement.id).toBe('name')
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it.each([
  ['absent selector', undefined],
  ['invalid selector', '['],
  ['disabled input', '#disabled'],
  ['non-focusable element', '#plain'],
])('uses autofocus after async setup with %s', async (_, initialFocus) => {
  await mount()
  const { component, finishSetup } = pendingPlugin(() => h('form', [
    h('input', { id: 'disabled', disabled: true }),
    h('div', { id: 'plain' }),
    h('input', { id: 'name', autofocus: true }),
  ]))
  const answer = openDialog(component, { title: 'Details', initialFocus })
  const dialog = await visible('Details')
  expect(document.activeElement).toBe(cross())
  finishSetup()
  await vi.waitFor(() => expect(dialog.querySelector('#name')).not.toBeNull())
  expect(document.activeElement.id).toBe('name')
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it.each([true, false])('applies initial focus rules when async setup finishes during enter (phone = %s)', async (phone) => {
  vp.phone = phone
  await mount()
  const component = {
    async setup() {
      onMounted(() => { document.querySelector('#fallback').value = 'Already filled' })
      return () => h('form', [
        h('input', { id: 'fallback', autofocus: true }),
        h('input', { id: 'name' }),
      ])
    },
  }
  const answer = openDialog(component, { title: 'Details', initialFocus: phone ? undefined : '#name' })
  const dialog = await visible('Details')
  expect(dialog.querySelector('#fallback')).not.toBeNull()
  expect(document.activeElement).toBe(phone ? cross() : dialog.querySelector('#name'))
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it.each([true, false])('preserves focus moved into the content as async setup resolves (during enter = %s)', async (duringEnter) => {
  await mount()
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  const { component, finishSetup } = pendingPlugin(() => h('form', [
    h('input', { id: 'name' }),
    h('input', { id: 'other-field' }),
  ]), () => document.querySelector('#other-field').focus())
  const answer = openDialog(component, { title: 'Details', initialFocus: '#name' })
  if (duringEnter) finishSetup()
  const dialog = await visible('Details')
  if (!duringEnter) finishSetup()
  await vi.waitFor(() => expect(dialog.querySelector('#name')).not.toBeNull())
  expect(document.activeElement.id).toBe('other-field')
  expect(focus.mock.contexts).not.toContain(dialog.querySelector('#name'))
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('preserves focus moved to a footer button while async setup is pending', async () => {
  await mount()
  const { component, finishSetup } = pendingPlugin(() => h('input', { id: 'name' }))
  const answer = openDialog(component, { title: 'Details', initialFocus: '#name' })
  const dialog = await visible('Details')
  const footerButton = cancel()
  footerButton.focus()
  finishSetup()
  await vi.waitFor(() => expect(dialog.querySelector('#name')).not.toBeNull())
  expect(document.activeElement).toBe(footerButton)
  footerButton.click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('does not transfer focus when a pending dialog starts closing', async () => {
  await mount(() => h('button', { id: 'opener' }, 'Open'))
  const opener = document.querySelector('#opener')
  opener.focus()
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  const { component, finishSetup } = pendingPlugin(() => h('input', { id: 'name' }))
  const answer = openDialog(component, { title: 'Details', initialFocus: '#name' })
  await visible('Details')
  finishSetup()
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
  expect(document.activeElement).toBe(opener)
  expect(focus.mock.contexts.some((element) => element.id === 'name')).toBe(false)
})

it('focuses the initial field exactly once for synchronous setup', async () => {
  await mount()
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  const answer = openDialog({ setup: () => () => h('input', { id: 'name' }) }, { title: 'Details', initialFocus: '#name' })
  const dialog = await visible('Details')
  const input = dialog.querySelector('#name')
  expect(document.activeElement).toBe(input)
  expect(focus.mock.contexts.filter((element) => element === input)).toHaveLength(1)
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
})

it('preserves focus, input and body lock in the top window when a lower window closes', async () => {
  await mount(() => [h('button', { id: 'opener' }, 'Open')])
  const opener = document.querySelector('#opener')
  opener.focus()
  let lower
  const first = openDialog(withControls(() => null, (dialog) => { lower = dialog }), { title: 'Lower' })
  await visible('Lower')
  const second = openDialog(() => h('input', { id: 'draft' }), { title: 'Upper' })
  const top = await visible('Upper')
  const input = top.querySelector('#draft')
  const closeButton = top.querySelector('.p-dialog-close-button')
  const cancelButton = top.querySelector('.p-dialog-footer button')
  // jsdom does not move focus for Tab. The browser enters these tab stops when it leaves the ends of the dialog.
  cancelButton.focus()
  top.querySelector('[data-pc-section=lastfocusableelement]').focus()
  expect(document.activeElement).toBe(closeButton)
  top.querySelector('[data-pc-section=firstfocusableelement]').focus()
  expect(document.activeElement).toBe(cancelButton)
  input.focus()
  input.value = 'Keep my draft'

  lower.close()
  await expect(first).resolves.toEqual(cancelled('close'))
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('Keep my draft')
  expect(hasLock()).toBe(true)
  pressEscape()
  await expect(second).resolves.toEqual(cancelled('escape'))
  expect(hasLock()).toBe(false)
})

it.each([false, true])('focuses the first available control or title when the upper field goes away (busy = %s)', async (busy) => {
  await mount(() => [h('button', { id: 'opener' }, 'Open')])
  document.querySelector('#opener').focus()
  let lower, upper
  const first = openDialog(withControls(() => null, (dialog) => { lower = dialog }), { title: 'Lower' })
  await visible('Lower')
  const second = openDialog(withControls(() => h('input', { id: 'draft' }), (dialog) => { upper = dialog }), { title: 'Upper' })
  const top = await visible('Upper')
  upper.setBusy(busy)
  await nextTick()
  const input = top.querySelector('#draft')
  input.focus()
  input.addEventListener('blur', () => { input.hidden = true }, { once: true })

  lower.close()
  await expect(first).resolves.toEqual(cancelled('close'))
  expect(document.activeElement).toBe(top.querySelector(busy ? '.p-dialog-title' : '.p-dialog-close-button'))
  upper.resolve()
  await expect(second).resolves.toEqual({ status: 'resolved', value: undefined })
})

it.each([false, true])('returns focus to the remaining modal when the opener is outside it (hidden = %s)', async (hidden) => {
  await mount(() => [h('button', { id: 'page-opener', hidden }, 'Open')])
  const first = openDialog(Blank, { title: 'Lower' })
  const lower = await visible('Lower')
  const answer = openDialog(Blank, { title: 'Upper', trigger: document.querySelector('#page-opener') })
  const upper = await visible('Upper')
  upper.querySelector('.p-dialog-close-button').click()
  await expect(answer).resolves.toEqual(cancelled('close'))
  expect(document.activeElement).toBe(lower.querySelector('.p-dialog-close-button'))
  pressEscape()
  await expect(first).resolves.toEqual(cancelled('escape'))
})

it.each(['Select', 'DatePicker'])('gives Escape to the %s panel first and then closes the dialog', async (name) => {
  await mount()
  const Picker = (await window.ITK.loadUi())[name]
  const options = name === 'Select' ? { options: ['One', 'Two'] } : {}
  const answer = openDialog(() => h(Picker, { ...options, 'aria-label': 'Pick an item' }), { title: 'Choose' })
  const dialog = await visible('Choose')
  const combo = dialog.querySelector('[role=combobox]')
  combo.focus()
  if (name === 'Select') combo.closest('.p-select').click()
  await settle()
  expect(combo.getAttribute('aria-expanded')).toBe('true')
  pressEscape(combo)
  await settle()
  expect(combo.getAttribute('aria-expanded')).toBe('false')
  expect(dialog.isConnected).toBe(true)
  pressEscape(combo)
  await expect(answer).resolves.toEqual(cancelled('escape'))
})

it.each([true, false])('preserves the real MediaDrawer scroll lock until the drawer closes (phone = %s)', async (phone) => {
  vp.phone = phone
  const item = ref({ id: 'document', type: 'pdf', name: 'Document.pdf', src: '/document.pdf', kb: 1 })
  await mount(() => [h(MediaDrawer, { item: item.value, usage: [], onClose: () => { item.value = null } })])
  await vi.waitFor(() => {
    expect(document.querySelector('.md-drawer')).not.toBeNull()
    expect(hasLock()).toBe(true)
  })
  const drawer = document.querySelector('.md-drawer')
  expect(drawer.textContent).toContain('Document.pdf')

  const answer = openDialog(Blank, { title: 'Media details' })
  await visible('Media details')
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
  expect(mask()).toBeNull()
  expect(document.querySelector('.md-drawer')).toBe(drawer)
  expect(item.value.id).toBe('document')
  expect(hasLock()).toBe(true)

  drawer.querySelector('.p-drawer-close-button').click()
  await vi.waitFor(() => {
    expect(item.value).toBeNull()
    expect(drawer.isConnected).toBe(false)
    expect(document.querySelector('.md-drawer')).toBeNull()
    expect(hasLock()).toBe(false)
  })
})

it.each([true, false])('returns to the trigger without locking scroll above the real modeless EditorSidebar (phone = %s)', async (phone) => {
  vp.phone = phone
  const ed = reactive({ sb: 'outline', sbFull: false, sections: [], insertAt: 0, curSec: null, info: {}, pubById: {}, tplInfo: { chg: false, n: 0 }, template: null, pane: 'form' })
  const ui = { toggleFull: vi.fn(), collapseSb: vi.fn(), goSb: vi.fn() }
  const Sidebar = {
    setup() {
      provide(EDITOR_KEY, ed)
      provide(EDITOR_UI_KEY, ui)
      return () => h(EditorSidebar)
    },
  }
  await mount(() => [h(Sidebar), h('button', { id: 'sidebar-opener' }, 'Open')])
  await vi.waitFor(() => expect(document.querySelector('.itk-ed-sb')).not.toBeNull())
  const sidebar = document.querySelector('.itk-ed-sb')
  expect(hasLock()).toBe(false)
  const trigger = document.querySelector('#sidebar-opener')
  const heading = sidebar.querySelector('h2')
  heading.focus()
  expect(document.activeElement).toBe(heading)

  const answer = openDialog(Blank, { title: 'Editor details', trigger })
  await visible('Editor details')
  expect(hasLock()).toBe(true)
  cancel().click()
  await expect(answer).resolves.toEqual(cancelled('close'))
  expect(mask()).toBeNull()
  expect(document.querySelector('.itk-ed-sb')).toBe(sidebar)
  expect(ed.sb).toBe('outline')
  expect(ui.collapseSb).not.toHaveBeenCalled()
  expect(hasLock()).toBe(false)
  expect(document.activeElement).toBe(trigger)
})

it.each(['close', 'route-change', 'component error'])('preserves the real core preview scroll lock after plugin %s', async (reason) => {
  const preview = ref(true)
  const router = await mount(() => preview.value ? [h(FullPreview, { page: { id: 'one', title: 'Preview', sections: [] } })] : [])
  await settle()
  expect(hasLock()).toBe(true)
  let controls
  const broken = ref(false)
  const cause = new Error('Plugin render failed')
  const component = withControls(() => { if (broken.value) throw cause; return h('input') }, (dialog) => { controls = dialog })
  const answer = openDialog(component, { title: 'Details' })
  await visible('Details')

  if (reason === 'component error') {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const rejected = expect(answer).rejects.toMatchObject({ code: 'COMPONENT_FAILED', cause })
    broken.value = true
    await rejected
  } else {
    if (reason === 'close') controls.close()
    else await router.push('/editor?item=two#details')
    await expect(answer).resolves.toEqual(cancelled(reason))
  }
  await settle()
  expect(controls.signal.aborted).toBe(true)
  expect(document.querySelector('.fp-dialog')).not.toBeNull()
  expect(mask()).toBeNull()
  expect(hasLock()).toBe(true)
  preview.value = false
  await settle()
  expect(hasLock()).toBe(false)
})

it('isolates a setup error without closing or changing another dialog', async () => {
  await mount()
  const existing = openDialog(() => h('input', { id: 'draft', value: 'Keep my draft' }), { title: 'Existing' })
  await visible('Existing')
  const cause = new Error('Plugin setup failed')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const broken = { setup() { throw cause }, render: Blank }
  await expect(openDialog(broken, { title: 'Broken' })).rejects.toMatchObject({ code: 'COMPONENT_FAILED', cause })
  await settle()
  expect(log).toHaveBeenCalledExactlyOnceWith(cause)
  expect(document.querySelectorAll('.itk-plugin-dialog')).toHaveLength(1)
  expect(document.querySelector('#draft').value).toBe('Keep my draft')
  expect(hasLock()).toBe(true)
  pressEscape()
  await expect(existing).resolves.toEqual(cancelled('escape'))
})

it('renders a plugin form after asynchronous setup and resolves its result', async () => {
  await mount()
  let finishSetup
  const ready = new Promise((resolve) => { finishSetup = resolve })
  const component = {
    props: ['dialog'],
    async setup({ dialog }) {
      await ready
      return () => h('form', {
        id: dialog.formId,
        onSubmit(event) { event.preventDefault(); dialog.resolve('async result') },
      }, [h('input', { id: 'async-draft' })])
    },
  }
  const answer = openDialog(component, { title: 'Asynchronous details', submitLabel: 'Save' })
  const dialog = await visible('Asynchronous details')
  expect(dialog.querySelector('form')).toBeNull()
  finishSetup()
  await vi.waitFor(() => expect(dialog.querySelector('#async-draft')).not.toBeNull())
  button('Save').click()
  await expect(answer).resolves.toEqual({ status: 'resolved', value: 'async result' })
})

it('isolates a rejected asynchronous setup without closing or changing another dialog', async () => {
  await mount()
  const existing = openDialog(() => h('input', { id: 'draft', value: 'Keep my draft' }), { title: 'Existing' })
  await visible('Existing')
  const cause = new Error('Plugin asynchronous setup failed')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  let failSetup
  const pending = new Promise((resolve, reject) => { failSetup = reject })
  const component = { async setup() { await pending; return Blank } }
  const answer = openDialog(component, { title: 'Asynchronous failure' })
  const failure = expect(answer).rejects.toMatchObject({ code: 'COMPONENT_FAILED', cause })
  await visible('Asynchronous failure')
  failSetup(cause)
  await failure
  await settle()
  expect(log).toHaveBeenCalledExactlyOnceWith(cause)
  expect(document.querySelectorAll('.itk-plugin-dialog')).toHaveLength(1)
  expect(document.querySelector('#draft').value).toBe('Keep my draft')
  expect(hasLock()).toBe(true)
  pressEscape()
  await expect(existing).resolves.toEqual(cancelled('escape'))
})

it('returns focus to the opener when a later render fails', async () => {
  await mount(() => [h('button', { id: 'opener' }, 'Open')])
  const trigger = document.querySelector('#opener')
  trigger.focus()
  const broken = ref(false)
  const cause = new Error('Plugin render failed')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const component = { setup: () => () => { if (broken.value) throw cause; return h('input', { id: 'draft' }) } }
  const answer = openDialog(component, { title: 'Edit details', initialFocus: '#draft' })
  await visible('Edit details')
  expect(document.activeElement.id).toBe('draft')
  const failure = expect(answer).rejects.toMatchObject({ code: 'COMPONENT_FAILED', cause })
  broken.value = true
  await failure
  expect(mask()).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

it('guards busy closes and duplicate submits, preserves failed input, and resolves while busy', async () => {
  await mount()
  let controls
  const error = ref('')
  const submitted = vi.fn((event) => { event.preventDefault(); controls.setBusy(true) })
  const component = withControls((dialog) => h('form', { id: dialog.formId, onSubmit: submitted }, [
    h('input', { id: 'draft' }),
    error.value && h('p', { role: 'alert' }, error.value),
  ]), (dialog) => { controls = dialog })
  const answer = openDialog(component, { title: 'Edit details', submitLabel: 'Save' })
  const dialog = await visible('Edit details')
  const input = dialog.querySelector('#draft')
  input.value = 'Keep my draft'
  for (const event of ['mousedown', 'mouseup']) mask().dispatchEvent(new MouseEvent(event, { bubbles: true }))
  await settle()
  expect(dialog.isConnected).toBe(true)

  const form = dialog.querySelector('form')
  const closeBeforeTheUpdate = cross()
  button('Save').click()
  closeBeforeTheUpdate.click()
  submitFromField(form)
  await nextTick()
  expect(submitted).toHaveBeenCalledOnce()
  expect(cancel().disabled).toBe(true)
  expect(cross()).toBeNull()
  expect(button('Save').disabled).toBe(true)
  controls.close()
  pressEscape(input)
  for (const event of ['mousedown', 'mouseup']) mask().dispatchEvent(new MouseEvent(event, { bubbles: true }))
  expect(controls.signal.aborted).toBe(false)

  error.value = 'Save failed'
  controls.setBusy(false)
  await nextTick()
  expect(dialog.querySelector('[role=alert]').textContent).toBe('Save failed')
  expect(input.value).toBe('Keep my draft')
  button('Save').click()
  expect(submitted).toHaveBeenCalledTimes(2)
  expect(controls.busy).toBe(true)
  controls.resolve(input.value)
  await expect(answer).resolves.toEqual({ status: 'resolved', value: 'Keep my draft' })
})

it('does not restore focus to the previous route and aborts every live dialog on host unmount', async () => {
  const router = await mount(() => [h('button', { id: 'opener' }, 'Open')])
  const opener = document.querySelector('#opener')
  opener.focus()
  const old = openDialog(Blank, { title: 'Old context' })
  await visible('Old context')
  await router.push('/other')
  await expect(old).resolves.toEqual(cancelled('route-change'))
  expect(document.activeElement).not.toBe(opener)

  let controls
  const first = openDialog(withControls(() => null, (dialog) => { controls = dialog }), { title: 'Open' })
  await visible('Open')
  controls.setBusy(true)
  const second = openDialog(Blank, { title: 'Waiting' })
  mounted.unmount()
  mounted = null
  await expect(Promise.all([first, second])).resolves.toEqual([cancelled('host-unmount'), cancelled('host-unmount')])
  expect(controls.signal.aborted).toBe(true)
  expect(mask()).toBeNull()
})

it('closes a busy dialog when the content language changes', async () => {
  await mount()
  let controls
  const answer = openDialog(withControls(() => null, (dialog) => { controls = dialog }), { title: 'Change content language' })
  await visible('Change content language')
  controls.setBusy(true)
  const previous = app.locale
  try {
    app.locale = previous === 'ru' ? 'en' : 'ru'
    await expect(answer).resolves.toEqual(cancelled('route-change'))
    expect(controls.signal.aborted).toBe(true)
    expect(mask()).toBeNull()
  } finally {
    app.locale = previous
  }
})
