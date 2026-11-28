// Draft of src/components/ui/useConfirm.js (SPEC 2.5): confirm() as a Promise over ConfirmationEventBus, one host (AppOverlaysProto.vue).
// Prototype P2. Labels are English literals here; the real adapter takes them from t('ui.yes') and t('ui.cancel').
import ConfirmationEventBus from 'primevue/confirmationeventbus'

/** How many times PrimeVue called the transition hooks passed through pt (P2 proof that the hooks fire). */
export const hookCalls = { shown: 0, hidden: 0 }
let hostAttached = false
let pending = null // last request that is not sent yet: before the host exists, or waiting for the previous dialog to finish hiding
let current = null // request that was sent to the bus and is not settled
let rendered = false // set by pt.transition.onEnter, cleared by onAfterLeave: the Dialog is (or was) really drawn

function settleRequest(request, value) {
  if (request.settled) return
  request.settled = true
  if (current === request) current = null
  if (pending === request) pending = null
  request.resolve(value)
}

function optionsOf(request) {
  const { title, message, confirmLabel, cancelLabel, danger } = request.opts
  return {
    header: title,
    message,
    acceptLabel: confirmLabel || 'Yes',
    rejectLabel: cancelLabel || 'Cancel',
    acceptProps: { severity: danger ? 'danger' : undefined },
    rejectProps: { severity: 'secondary', variant: 'outlined' },
    defaultFocus: danger ? 'reject' : 'accept',
    closeOnEscape: false, // read in confirmdialog/index.mjs (computed closeOnEscape); the field is missing in the d.ts
    blockScroll: true,
    accept: () => settleRequest(request, true),
    reject: () => settleRequest(request, false),
    onHide: () => settleRequest(request, false),
  }
}

function send(request) {
  pending = pending === request ? null : pending
  current = request
  ConfirmationEventBus.emit('confirm', optionsOf(request))
}

/** confirm({ title, message, confirmLabel, cancelLabel, danger }) => Promise<boolean>. A newer call settles the older unfinished one with false. */
export function confirm(opts = {}) {
  return new Promise((resolve) => {
    const request = { opts, resolve, settled: false }
    const wasSent = current
    if (pending) settleRequest(pending, false)
    if (wasSent) settleRequest(wasSent, false)
    if (!hostAttached) { pending = request; return }
    if (wasSent) {
      ConfirmationEventBus.emit('close')
      // a Dialog that is really drawn must finish hiding first (confirmHidden sends the request): only then it passes onAfterEnter again and focuses the right button
      if (rendered) { pending = request; return }
    }
    send(request)
  })
}
export const useConfirm = () => confirm

export function attachConfirmHost() {
  hostAttached = true
  if (pending && !rendered) send(pending)
}
export function detachConfirmHost() {
  hostAttached = false
  rendered = false
  if (current) settleRequest(current, false)
}
/** pt.transition.onEnter of ConfirmDialog. */
export function confirmShown() { rendered = true; hookCalls.shown++ }
/** pt.transition.onAfterLeave of ConfirmDialog. */
export function confirmHidden() {
  rendered = false
  hookCalls.hidden++
  if (pending && hostAttached) send(pending)
}
/** Escape from the layer coordinator: answer false and close the dialog. */
export function dismissConfirm() {
  if (current) settleRequest(current, false)
  ConfirmationEventBus.emit('close')
}
/** Test helper. */
export function resetConfirm() {
  if (pending) settleRequest(pending, false)
  if (current) settleRequest(current, false)
  hostAttached = false
  rendered = false
  pending = null
  current = null
  hookCalls.shown = 0
  hookCalls.hidden = 0
}
