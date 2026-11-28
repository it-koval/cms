// Promise-based confirmation, on PrimeVue ConfirmDialog (SPEC 2.5).
//   const confirm = useConfirm()
//   if (await confirm({ title: 'Удалить секцию?', message: '...', confirmLabel: 'Удалить', danger: true })) { ... }
// It works from anywhere, also outside setup() (plugins/registry.js, composables/useUnsavedChanges.js, useActions.js), so it does not use primevue/useconfirm:
// the request goes over ConfirmationEventBus. The one <ConfirmDialog> lives in AppOverlays.vue (mounted once in App.vue and in TwoFactorEnrol.vue).
// A newer confirm() settles the older unfinished one with false, wherever that one is (waiting, sent, drawn, shown).
import { reactive } from 'vue'
import ConfirmationEventBus from 'primevue/confirmationeventbus'
import { t } from '@/i18n/index.js'

// The old state of ConfirmDialog.vue. Nothing in the core feeds it any more; the old component stays for the plugin registry (src/plugins/registry.js) until stage 8, which removes both.
export const confirmState = reactive({ open: false, title: '', message: '', confirmLabel: t('ui.yes'), cancelLabel: t('ui.cancel'), danger: false, resolve: null })
export function settle(value) {
  const r = confirmState.resolve
  confirmState.open = false
  confirmState.resolve = null
  if (r) r(value)
}

let hostAttached = false
let pending = null // the last request that is not sent yet: no host, or waiting for the previous dialog to finish hiding
let current = null // the request that was sent to the bus and is not settled
let rendered = false // set by pt.transition.onEnter, cleared by onAfterLeave: the Dialog is (or was) really drawn

/** Settles a request once. */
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
    acceptLabel: confirmLabel || t('ui.yes'),
    rejectLabel: cancelLabel || t('ui.cancel'),
    acceptProps: { severity: danger ? 'danger' : undefined },
    rejectProps: { severity: 'secondary', variant: 'outlined' },
    defaultFocus: danger ? 'reject' : 'accept',
    // read by ConfirmDialog (computed closeOnEscape in confirmdialog/index.mjs), missing from its d.ts: Escape is the layer of the coordinator (AppOverlays), not PrimeVue
    closeOnEscape: false,
    blockScroll: true,
    accept: () => settleRequest(request, true),
    reject: () => settleRequest(request, false),
    onHide: () => settleRequest(request, false),
  }
}

function send(request) {
  if (pending === request) pending = null
  current = request
  ConfirmationEventBus.emit('confirm', optionsOf(request))
}

/** confirm({ title, message, confirmLabel, cancelLabel, danger }) => Promise<boolean>. */
export function confirm(opts = {}) {
  return new Promise((resolve) => {
    const request = { opts, resolve, settled: false }
    const wasSent = current
    if (pending) settleRequest(pending, false)
    if (wasSent) settleRequest(wasSent, false)
    if (!hostAttached) { pending = request; return }
    if (wasSent) {
      ConfirmationEventBus.emit('close')
      // a Dialog that is really drawn must finish hiding first (confirmHidden sends the request): only then it goes through onAfterEnter again and focuses the right button
      if (rendered) { pending = request; return }
    }
    send(request)
  })
}
export const useConfirm = () => confirm

/** AppOverlays calls this when it mounts: a request that came before the host exists is shown now. */
export function attachConfirmHost() {
  hostAttached = true
  if (pending && !rendered) send(pending)
}
/** AppOverlays calls this when it unmounts. */
export function detachConfirmHost() {
  hostAttached = false
  rendered = false
  if (current) settleRequest(current, false)
}
/** pt.transition.onEnter of ConfirmDialog: the Dialog is drawn. */
export function confirmShown() { rendered = true }
/** pt.transition.onAfterLeave of ConfirmDialog: it is gone; a request that waited for that is sent now. */
export function confirmHidden() {
  rendered = false
  if (pending && hostAttached) send(pending)
}
/** Escape from the layer coordinator: answer false and close the dialog. */
export function dismissConfirm() {
  if (current) settleRequest(current, false)
  ConfirmationEventBus.emit('close')
}

/** Test helper: back to the state before any host and any request. */
export function resetConfirm() {
  if (pending) settleRequest(pending, false)
  if (current) settleRequest(current, false)
  hostAttached = false
  rendered = false
  pending = null
  current = null
}
