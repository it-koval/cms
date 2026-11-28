// Draft of src/components/ui/useToast.js (SPEC 2.5): toast.show/error/dismiss over ToastEventBus, registry toastState.items, queue before the host exists.
// Prototype P2.
import { reactive } from 'vue'
import ToastEventBus from 'primevue/toasteventbus'

export const toastState = reactive({ items: [] })
let seq = 0
let hostAttached = false
let queue = [] // ids of records not sent to the bus yet

const messageOf = (item) => ({
  id: item.id,
  severity: item.err ? 'error' : 'success',
  summary: item.message,
  life: item.life,
  closable: true,
  undo: item.undo,
  undoLabel: item.undoLabel,
  owner: item.owner,
})

function sendItem(id) {
  const item = toastState.items.find((x) => x.id === id) // always read the registry anew: tests assign toastState.items = []
  if (item) ToastEventBus.emit('add', messageOf(item))
}

function removeRecord(id) {
  const i = toastState.items.findIndex((x) => x.id === id)
  if (i >= 0) toastState.items.splice(i, 1)
}

export function dismiss(id) {
  ToastEventBus.emit('remove', { id }) // an object: a bare number removes nothing (toast/index.mjs remove(), params.message.id)
  queue = queue.filter((x) => x !== id)
  removeRecord(id)
}

export function dismissOwner(owner) {
  toastState.items.filter((x) => x.owner === owner).forEach((x) => dismiss(x.id))
}

/** Called from <Toast @close @life-end>. Repeats are harmless. */
export function toastGone(id) {
  removeRecord(id)
}

function show(message, opts = {}) {
  const err = !!opts.err
  const undo = opts.undo || null
  const item = { id: ++seq, message, err, undo, undoLabel: opts.undoLabel || 'Undo', owner: opts.owner || '', life: opts.timeout || (err ? 6000 : undo ? 7000 : 3800) }
  while (toastState.items.length >= 3) dismiss(toastState.items[0].id)
  toastState.items.push(item)
  if (hostAttached) sendItem(item.id)
  else queue.push(item.id)
  return item.id
}

export const toast = {
  show,
  error: (message, opts = {}) => show(message, { ...opts, err: true }),
  dismiss,
  dismissOwner,
}
export const useToast = () => toast

export function attachToastHost() {
  hostAttached = true
  const ids = queue
  queue = []
  ids.forEach(sendItem)
}
export function detachToastHost() {
  hostAttached = false
}

/** SPEC 2.5: role and aria-live per severity. Passed to <Toast :pt>; the message component receives it as pt.message(options). */
export const TOAST_PT = {
  message: ({ props }) => ({
    role: props.message.severity === 'error' ? 'alert' : 'status',
    'aria-live': props.message.severity === 'error' ? 'assertive' : 'polite',
  }),
}

/** Test helper. */
export function resetToast() {
  toastState.items = []
  queue = []
  hostAttached = false
}
