// Toasts with an optional «отменить» action, on PrimeVue Toast (SPEC 2.5).
//   const toast = useToast()
//   toast.show('Сохранено')
//   toast.show('Элемент удалён', { undo: () => restore(), undoLabel: 'вернуть' })
//   toast.error('Не получилось')
//   toast.show('...', { owner: 'editor', undo }); toast.dismissOwner('editor')   a toast whose action only works on one screen goes away with it
// The API is that of the old ToastHost. It works from anywhere, also outside setup() (plugin scripts, plain modules), so it does not use primevue/usetoast:
// it sends messages over ToastEventBus. The one <Toast> lives in AppOverlays.vue (mounted once in App.vue and in TwoFactorEnrol.vue); a message sent before that host
// exists waits in a queue. The registry `toastState.items` keeps one record per live message ({ id, message, err, undo, undoLabel, owner }): tests and the host read it.
import { reactive } from 'vue'
import ToastEventBus from 'primevue/toasteventbus'
import { t } from '@/i18n/index.js'

export const toastState = reactive({ items: [] })
let seq = 0
let hostAttached = false
let queue = [] // ids of records that are not sent to the bus yet (no host)
const lives = new Map() // id -> milliseconds the message stays

const messageOf = (item) => ({
  id: item.id,
  severity: item.err ? 'error' : 'success',
  summary: item.message,
  life: lives.get(item.id),
  closable: true,
  undo: item.undo,
  undoLabel: item.undoLabel,
  owner: item.owner,
})

function send(id) {
  const item = toastState.items.find((x) => x.id === id) // always read the registry anew: tests assign toastState.items = []
  if (item) ToastEventBus.emit('add', messageOf(item))
}

function removeRecord(id) {
  const i = toastState.items.findIndex((x) => x.id === id)
  if (i >= 0) toastState.items.splice(i, 1)
  lives.delete(id)
}

/** Removes the message from the screen and from the registry. The bus wants an object: a bare number removes nothing. */
export function dismiss(id) {
  ToastEventBus.emit('remove', { id })
  queue = queue.filter((x) => x !== id)
  removeRecord(id)
}

export function dismissOwner(owner) {
  toastState.items.filter((item) => item.owner === owner).forEach((item) => dismiss(item.id))
}

/** Called by AppOverlays on <Toast @close @life-end>: the message is gone from the screen, drop its record. A repeat is harmless. */
export function toastGone(id) {
  removeRecord(id)
}

function show(message, opts = {}) {
  const err = !!opts.err
  const undo = opts.undo || null
  const item = { id: ++seq, message, err, undo, undoLabel: opts.undoLabel || t('ui.toast_undo'), owner: opts.owner || '' }
  lives.set(item.id, opts.timeout || (undo ? 7000 : 3800))
  while (toastState.items.length >= 3) dismiss(toastState.items[0].id)
  toastState.items.push(item)
  if (hostAttached) send(item.id)
  else queue.push(item.id)
  return item.id
}

export const toast = {
  show,
  error: (message, opts = {}) => show(message, { ...opts, err: true, timeout: opts.timeout || 6000 }),
  dismiss,
  dismissOwner,
}
export const useToast = () => toast

/** AppOverlays calls this when it mounts: what waited in the queue goes to the screen. */
export function attachToastHost() {
  hostAttached = true
  const ids = queue
  queue = []
  ids.forEach(send)
}
/** AppOverlays calls this when it unmounts: new messages wait again. */
export function detachToastHost() {
  hostAttached = false
}

/** pt of <Toast>: the voice of a message by its severity (a pt function; the `container` slot would lose the message markup). */
export const TOAST_PT = {
  message: ({ props }) => ({
    role: props.message.severity === 'error' ? 'alert' : 'status',
    'aria-live': props.message.severity === 'error' ? 'assertive' : 'polite',
  }),
}

/** Test helper: back to the state before any host and any message. */
export function resetToast() {
  toastState.items = []
  queue = []
  lives.clear()
  hostAttached = false
}
