// Public dialog requests and their lifecycle. The host renders these records in the admin app.
import { isRef, isVNode, markRaw, nextTick, shallowReactive, toRaw, unref, watch } from 'vue'
import { t } from '@/i18n/index.js'
import { warnTemplateOption } from './state.js'

const dialogs = shallowReactive([])
let stopWatching = null
let loadingUi = null
let uiLoader = null
let generation = 0
let sequence = 0

export const entries = () => dialogs

export function attachHost(fullPath, contentLocale) {
  stopWatching ??= watch([fullPath, contentLocale], ([path, locale], [oldPath, oldLocale]) => {
    if ((path != null && path !== oldPath) || locale !== oldLocale) closeAll('route-change')
  }, { flush: 'sync' })
}

export function detachHost() {
  stopWatching?.()
  stopWatching = null
  closeAll('host-unmount')
}

export function closeAll(reason) {
  generation++
  for (const entry of [...dialogs]) entry.dismiss(reason)
}

export function resetDialogs() {
  detachHost()
  loadingUi = null
}

const object = (value) => !!value && typeof value === 'object' && !Array.isArray(value)
const nonBlank = (value) => typeof value === 'string' && value.trim() !== ''

function invalidOption(options) {
  if (!object(options)) return 'options'
  if (!nonBlank(options.title)) return 'title'
  const { key, props, initialFocus, trigger, submitLabel } = options
  if (key !== undefined && !nonBlank(key)) return 'key'
  if (props !== undefined) {
    if (!object(props)) return 'props'
    if ('dialog' in props) return 'props.dialog'
  }
  if (initialFocus !== undefined && typeof initialFocus !== 'string') return 'initialFocus'
  if (trigger != null && !(trigger instanceof HTMLElement)) return 'trigger'
  if (submitLabel !== undefined && (!(typeof submitLabel === 'string' || isRef(submitLabel)) || typeof unref(submitLabel) !== 'string')) return 'submitLabel'
  return null
}

function invalidComponent(component, name) {
  if (typeof component === 'function') return null
  if (component == null) return 'empty'
  if (isVNode(component)) return 'VNode'
  if (!object(component)) return typeof component
  if (warnTemplateOption('dialogs', name, component)) return 'template'
  if (typeof component.render === 'function' || typeof component.setup === 'function' || component.extends || component.mixins?.length) return null
  return 'missing render or setup'
}

export class ItkDialogError extends Error {
  constructor(code, message, cause) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'ItkDialogError'
    this.code = code
  }
}

function dialogError(code, params, cause) {
  return new ItkDialogError(code, t(`core.dialog_err_${code.toLowerCase()}`, params), cause)
}

/** The registry supplies the private lazy imports, independently of the mutable public ITK object. */
export function setUiLoader(loader) {
  uiLoader = loader
  loadingUi = null
}

function loadUi() {
  // Both dependencies share one attempt and keep their successful result. A failed attempt can be retried.
  if (!loadingUi) {
    const attempt = Promise.resolve().then(() => uiLoader()).catch((error) => {
      if (loadingUi === attempt) loadingUi = null
      throw error
    })
    loadingUi = attempt
  }
  return loadingUi
}

export function openDialog(component, options) {
  const option = invalidOption(options)
  if (option) return Promise.reject(dialogError('INVALID_OPTIONS', { option }))
  const detail = invalidComponent(component, options.key ?? options.title)
  if (detail) return Promise.reject(dialogError('INVALID_COMPONENT', { detail }))
  if (!stopWatching) return Promise.reject(dialogError('HOST_UNAVAILABLE'))

  const existing = options.key && dialogs.find((entry) => entry.options.key === options.key)
  if (existing) return existing.promise

  const active = document.activeElement
  const trigger = options.trigger ?? (active === document.body ? null : active)
  const context = generation
  const formId = `itk-dialog-${++sequence}`
  const abort = new AbortController()
  let fulfill, reject
  const promise = new Promise((resolve, fail) => { fulfill = resolve; reject = fail })
  let shown = false
  let closing = null
  let finished = false

  const controls = Object.freeze({
    formId,
    get busy() { return entry.busy },
    signal: abort.signal,
    setBusy(value) { if (!closing && !finished) entry.busy = !!value },
    close() { entry.cancel('close') },
    resolve(value) { beginClose({ status: 'resolved', value }) },
  })
  const entry = shallowReactive({
    component: markRaw(toRaw(component)),
    options: { ...options, props: { ...options.props } },
    trigger, controls, promise,
    busy: false, visible: false, ready: false, ui: null, frame: null,
    shown() { shown = true },
    cancel(reason) { if (!entry.busy) beginClose({ status: 'cancelled', reason }) },
    dismiss(reason) { finish(closing ?? { status: 'cancelled', reason }) },
    afterHide(restoreFocus) { if (closing) finish(closing, null, restoreFocus) },
    fail(error, restoreFocus) { fail('COMPONENT_FAILED', error, restoreFocus) },
    failUi(error) { fail('UI_LOAD_FAILED', error) },
  })

  function beginClose(result) {
    if (finished || closing) return
    closing = result
    entry.visible = false
    abort.abort()
    if (!shown) finish(result)
  }

  function fail(code, cause, restoreFocus) {
    if (finished) return
    console.error(cause)
    finish(closing, closing ? null : dialogError(code, undefined, cause), restoreFocus)
  }

  function finish(result, error, restoreFocus) {
    if (finished) return
    finished = true
    entry.visible = false
    dialogs.splice(dialogs.indexOf(entry), 1)
    abort.abort()
    const settle = () => error ? reject(error) : fulfill(result)
    if (restoreFocus) {
      nextTick(() => {
        try {
          if (context === generation) restoreFocus()
        } catch (cause) {
          console.error(cause)
        }
        settle()
      })
    } else settle()
  }

  dialogs.push(entry)
  loadUi().then(([ui, { default: frame }]) => {
    if (finished || context !== generation) return
    entry.ui = ui
    entry.frame = markRaw(frame)
    entry.ready = true
    entry.visible = true
  }, entry.failUi)
  return promise
}
