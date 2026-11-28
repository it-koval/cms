<script setup>
import { computed, nextTick, onErrorCaptured, onUnmounted, unref } from 'vue'
import { hasOpenOverlay, syncScrollLock, topCandidate, useLayer } from './overlayStack.js'
import { t } from '@/i18n/index.js'
import { vp } from '@/utils/viewport.js'

const { entry } = defineProps({ entry: { type: Object, required: true } })
const { controls, options, trigger, ui } = entry
const FOCUSABLE = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex],[contenteditable=true]'
const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=color]),textarea,[contenteditable="true"]'
const CONTENT_AUTOFOCUS = '[data-itk-dialog-content] [autofocus]'
let shown = false
let entered = false
let focusBeforeEnter
const submitLabel = computed(() => {
  const label = unref(options.submitLabel)
  return typeof label === 'string' ? label.trim() : ''
})

function initial(root = dialogRoot()) {
  const selector = options.initialFocus
  try {
    const preferred = selector && root?.querySelector(selector)
    if (canFocus(preferred) && (preferred.tabIndex >= 0 || preferred.isContentEditable || preferred.matches(FOCUSABLE))) return selector
  } catch {
    // An invalid selector uses the same fallback as a selector with no match.
  }
  return CONTENT_AUTOFOCUS
}

const layer = useLayer({ close: () => entry.cancel('escape'), initial, restoreFocus: false, scrollLock: true })
const dialogRoot = () => document.querySelector(`[data-itk-layer="${layer.id}"]`)
const bind = {
  ...layer.bind,
  onShow() {
    shown = true
    focusBeforeEnter = document.activeElement
    entry.shown()
    layer.bind.onShow()
  },
  onHide() {
    const top = topCandidate()
    const upper = top && !top.contains(dialogRoot()) ? top : null
    const focused = document.activeElement
    layer.bind.onHide()
    // PrimeVue restores its opener after emitting hide. Give focus back to the upper layer if it was moved.
    if (upper) queueMicrotask(() => restoreUpperFocus(upper, focused))
  },
  onAfterHide() {
    layer.bind.onAfterHide()
    entry.afterHide(restoreFocus)
  },
}
const pt = { transition: { onAfterEnter() { entered = true; focusBeforeEnter = null } } }

async function onContentResolved() {
  // Synchronous content resolves before show and already uses the layer's initial focus.
  if (!shown || !entry.visible) return
  await nextTick() // Let the plugin's mounted hooks establish focus and field values first.
  if (!entry.visible) return
  const root = dialogRoot()
  if (!root || !topCandidate()?.contains(root)) return

  const target = root.querySelector(initial(root))
  const filledOnTouch = (vp.phone || vp.touch) && target?.matches(TEXT_FIELD) && String(target.value ?? target.textContent).trim() !== ''

  // Prevent native autofocus and PrimeVue's enter hook from bypassing the chosen target or the touch rule.
  if (!entered || filledOnTouch) {
    root.querySelectorAll(CONTENT_AUTOFOCUS).forEach((element) => element.removeAttribute('autofocus'))
  }

  const active = document.activeElement
  const onDialog = active === root || active === root.querySelector('[data-itk-dialog-close]')
  const preferred = !filledOnTouch && canFocus(target) ? target : null
  if (!entered) {
    // PrimeVue is about to focus its marked element. Keep any focus the plugin has already set.
    if (!onDialog && root.contains(active)) active.setAttribute('autofocus', '')
    else if (onDialog || active === focusBeforeEnter) preferred?.setAttribute('autofocus', '')
  } else if (onDialog && active !== preferred) {
    preferred?.focus({ preventScroll: true })
  }
}

function canFocus(element) {
  if (!(element instanceof HTMLElement) || !document.contains(element) || element.closest('[hidden], [inert]') || element.matches(':disabled')) return false
  if (getComputedStyle(element).visibility !== 'visible') return false
  for (let node = element; node; node = node.parentElement) {
    if (getComputedStyle(node).display === 'none') return false
  }
  return true
}

function restoreUpperFocus(top, focused) {
  if (topCandidate() !== top || top.contains(document.activeElement)) return
  if (top.contains(focused) && canFocus(focused)) {
    focused.focus({ preventScroll: true })
    if (top.contains(document.activeElement)) return
  }

  const first = [...top.querySelectorAll(FOCUSABLE)].find((el) =>
    (el.tabIndex >= 0 || el.isContentEditable) && !el.closest('[aria-hidden="true"]') && canFocus(el),
  )
  if (first) {
    first.focus({ preventScroll: true })
    if (top.contains(document.activeElement)) return
  }

  const dialog = top.querySelector('[role="dialog"]') ?? top
  const title = document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')
  if (top.contains(title) && canFocus(title)) {
    if (!title.hasAttribute('tabindex')) title.tabIndex = -1
    title.focus({ preventScroll: true })
  }
}

function restoreFocus() {
  const top = topCandidate()
  if (!top || !hasOpenOverlay()) {
    if (canFocus(trigger)) trigger.focus({ preventScroll: true })
    return
  }
  if (top.contains(document.activeElement)) return
  if (top.contains(trigger) && canFocus(trigger)) {
    trigger.focus({ preventScroll: true })
    return
  }
  const modal = top.matches('[aria-modal=true]') ? top : top.querySelector('[aria-modal=true]')
  if (modal) {
    const preferred = modal.querySelector('[autofocus]')
    const fallback = canFocus(preferred) ? preferred : [...modal.querySelectorAll('button:not([disabled])')].find(canFocus)
    const target = fallback || modal
    target.focus({ preventScroll: true })
  }
}

function guardSubmit(event) {
  if (event.target.id !== controls.formId || (!controls.busy && !controls.signal.aborted)) return
  event.preventDefault()
  event.stopImmediatePropagation()
}

onErrorCaptured((error) => { entry.fail(error, restoreFocus); return false })
// An early close can unmount the Dialog before its enter hook has locked the body.
onUnmounted(() => syncScrollLock(true))
</script>

<template>
  <component
    :is="ui.Dialog" v-bind="bind" :visible="entry.visible" modal :header="options.title" class="itk-plugin-dialog"
    :close-on-escape="false" :closable="!controls.busy" :dismissable-mask="false" :draggable="false" :tabindex="-1"
    :content-props="{ 'data-itk-dialog-content': '', onSubmitCapture: guardSubmit }"
    :close-button-props="{ 'data-itk-dialog-close': '' }" :pt="pt" @update:visible="(value) => { if (!value) controls.close() }"
  >
    <Suspense @resolve="onContentResolved">
      <component :is="entry.component" v-bind="options.props" :dialog="controls" />
    </Suspense>
    <template #footer>
      <component :is="ui.Button" type="button" variant="outlined" severity="secondary" :disabled="controls.busy" :label="t('core.dialog_cancel')" @click="controls.close()" />
      <component v-if="submitLabel" :is="ui.Button" type="submit" :form="controls.formId" :loading="controls.busy" :label="submitLabel" />
    </template>
  </component>
</template>

<style>
@layer itk-admin {
  .itk-plugin-dialog .p-dialog-header { min-height: 48px; padding: 2px 12px; gap: 8px; }
  .itk-plugin-dialog .p-dialog-title { min-width: 0; overflow-wrap: anywhere; }
  .itk-plugin-dialog .p-dialog-header-actions { flex-shrink: 0; }
  .itk-plugin-dialog .p-dialog-content { min-height: 0; overflow: auto; padding: 0 12px 12px; }
  .itk-plugin-dialog .p-dialog-footer { flex-wrap: wrap; padding-inline: 12px; }
  .itk-plugin-dialog .p-dialog-footer .p-button { max-width: 100%; overflow-wrap: anywhere; }
  @media (min-width: 768px) {
    .itk-plugin-dialog.p-dialog { width: 520px; max-width: calc(100vw - 24px); }
    .itk-plugin-dialog .p-dialog-header { min-height: 0; padding: var(--p-dialog-header-padding); gap: 0; }
    .itk-plugin-dialog .p-dialog-content { padding: var(--p-dialog-content-padding); }
    .itk-plugin-dialog .p-dialog-footer { padding: var(--p-dialog-footer-padding); }
  }
}
</style>
