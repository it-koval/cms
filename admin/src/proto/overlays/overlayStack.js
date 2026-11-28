// Draft of src/components/ui/overlayStack.js (SPEC 7.1): one Escape listener, one layer closed per press, focus in and focus back.
// Prototype P2/P8. Not wired into the admin: only the overlays prototype page and its tests import it.
import { getCurrentInstance, onBeforeUnmount } from 'vue'
import { vp } from '@/utils/viewport.js'

/** P8 fixes this list against the real DOM (REPORT.md). Starting set from SPEC 7.1 plus the classes found by P8. */
export const OVERLAY_SELECTOR = [
  '.p-dialog-mask', '.p-drawer-mask', '.p-popover', '.p-menu-overlay', '.p-select-overlay', '.p-multiselect-overlay',
  '.p-datepicker-panel', '.p-autocomplete-overlay', '.p-colorpicker-panel', '[data-itk-layer]', '.scrim', '.pop',
  // found by P8 in the real DOM, not in the SPEC list: panels of components we do not use yet but a plugin or a later stage may
  '.p-treeselect-overlay', '.p-cascadeselect-overlay', '.p-tieredmenu-overlay', '.p-contextmenu', '.p-confirmpopup',
].join(', ')
/** Never count as a layer: they must not stop Escape from closing the layer under them. */
export const IGNORED_SELECTOR = '.p-tooltip, .p-toast'

const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=color]),textarea,[contenteditable="true"]'
const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]'

/** The class PrimeVue puts on body while a modal Dialog or a Drawer with blockScroll is open. */
export const SCROLL_LOCK_CLASS = 'p-overflow-hidden'

const layers = new Map() // id -> { close, initial, restoreFocus, remembered, open }
const opened = [] // ids of open layers, in opening order
let seq = 0

/** Direct children of body that look like an overlay (the Portal of PrimeVue puts every overlay there). */
export function overlayCandidates() {
  if (typeof document === 'undefined') return []
  return [...document.body.children].filter((el) => el.matches(OVERLAY_SELECTOR) && !el.matches(IGNORED_SELECTOR))
}

/**
 * True when some overlay (ours or a PrimeVue panel) is in body. A modeless layer (the editor sidebar: Drawer position=left :modal=false, I20)
 * does not count: it is open all the time and must not switch off the global Escape of the page editor (SPEC 7.1, PageEditor.vue:285).
 */
export function hasOpenOverlay() {
  return overlayCandidates().some((el) => {
    const own = el.hasAttribute('data-itk-layer') ? el : el.querySelector('[data-itk-layer]')
    return !(own && own.hasAttribute('data-itk-modeless'))
  })
}

const zOf = (el) => parseInt(getComputedStyle(el).zIndex, 10) || 0

/** Highest computed z-index; on a tie the last one in DOM order. DOM order alone is wrong: a Portal is placed where its component mounted, not where it opened. */
export function topCandidate() {
  let top = null
  let topZ = -Infinity
  for (const el of overlayCandidates()) {
    // a registered layer that already fired `hide` only plays its leave animation: it must not shadow the layer below
    const own = el.hasAttribute('data-itk-layer') ? el : el.querySelector('[data-itk-layer]')
    const known = own && layers.get(own.getAttribute('data-itk-layer'))
    if (known && !known.open) continue
    const z = zOf(el)
    if (z >= topZ) { top = el; topZ = z }
  }
  return top
}

function rootOf(id) {
  return document.querySelector(`[data-itk-layer="${id}"]`)
}

function onKeydown(event) {
  if (event.key !== 'Escape' || event.isComposing) return
  // Rule (review fix, proposal for SPEC 7.1): an Escape that something else already took (event.defaultPrevented: a drag session or an undoable keyboard
  // move of useSortableList, which listen on window in the capture phase, before this listener) does not close a layer as well.
  if (event.defaultPrevented) return
  const top = topCandidate()
  if (!top) return
  const root = top.hasAttribute('data-itk-layer') ? top : top.querySelector('[data-itk-layer]')
  if (!root) return // a panel of Select, MultiSelect, DatePicker or a plugin overlay: the component closes itself
  const id = root.getAttribute('data-itk-layer')
  const layer = layers.get(id)
  if (!layer || !layer.open) return
  event.preventDefault()
  event.stopImmediatePropagation()
  layer.close?.()
}

if (typeof document !== 'undefined' && !globalThis.__itkOverlayStackInstalled) {
  globalThis.__itkOverlayStackInstalled = true
  document.addEventListener('keydown', onKeydown, true)
}

const isTouch = () => vp.touch || vp.phone

function pickInitial(root, initial) {
  const selector = typeof initial === 'function' ? initial() : initial
  let target = selector ? root.querySelector(selector) : null
  // touch rule (7.4): a filled text field is not focused on a finger, the keyboard would cover the layer
  if (target && isTouch() && target.matches(TEXT_FIELD) && String(target.value ?? target.textContent).trim()) {
    target = [...root.querySelectorAll(FOCUSABLE)].find((el) => !el.matches(TEXT_FIELD) && !el.closest('.p-hidden-accessible')) || null // the focus-trap sentinels of PrimeVue are not a target
  }
  return target
}

/**
 * Registers an overlay in the stack. Call in setup(). Put `v-bind="layer.bind"` on Dialog, Drawer, Popover, Menu (and set :close-on-escape="false" where the prop exists).
 * scrollLock: boolean or function; true while the layer's component blocks page scroll (modal Dialog, Drawer with :block-scroll): keeps the lock while another such layer is open.
 * modeless: a layer that is open all the time and does not block the page (hasOpenOverlay() ignores it, Escape still closes it).
 * close: called by the coordinator on Escape, holds every guard of the screen. initial: selector (or function returning one). restoreFocus: false for Dialog and ConfirmDialog (they return focus themselves).
 */
export function useLayer({ close, initial, restoreFocus = true, modeless = false, scrollLock = false } = {}) {
  const id = `l${++seq}`
  const layer = { close, initial, restoreFocus, remembered: null, open: false, wasTop: false, scrollLock }
  layers.set(id, layer)

  const unregister = () => {
    layer.open = false
    const i = opened.indexOf(id)
    if (i >= 0) opened.splice(i, 1)
    layers.delete(id)
  }

  function onShow() {
    layer.open = true
    if (!opened.includes(id)) opened.push(id)
    const root = rootOf(id)
    if (!root) return
    // the element focus goes back to: remember(el), else what had focus before the layer opened (if outside of it)
    if (!layer.remembered) {
      const active = document.activeElement
      if (active && active !== document.body && !root.contains(active)) layer.remembered = active
    }
    if (!layer.initial) return
    const target = pickInitial(root, layer.initial)
    if (!target) return
    root.querySelectorAll('[autofocus]').forEach((el) => el.removeAttribute('autofocus'))
    target.setAttribute('autofocus', '')
    const autoFocused = document.activeElement
    Promise.resolve().then(() => {
      const active = document.activeElement
      if (active !== target && (!root.contains(active) || active === autoFocused)) target.focus({ preventScroll: true })
    })
  }

  function onHide() {
    const wasTop = opened.at(-1) === id
    layer.open = false
    const i = opened.indexOf(id)
    if (i >= 0) opened.splice(i, 1)
    const back = layer.remembered
    layer.remembered = null
    if (layer.restoreFocus && wasTop && back && document.contains(back)) back.focus({ preventScroll: true })
  }

  // PrimeVue blocks page scroll with one class and no counter: the first of two stacked modal layers to finish hiding removes it for both
  // (blockBodyScroll/unblockBodyScroll). `after-hide` comes after that removal, so a layer that still has a lock open puts the class back.
  function onAfterHide() {
    const locks = (other) => { const l = layers.get(other); return typeof l?.scrollLock === 'function' ? l.scrollLock() : !!l?.scrollLock }
    if (opened.some(locks)) document.body.classList.add(SCROLL_LOCK_CLASS)
  }

  if (getCurrentInstance()) onBeforeUnmount(unregister)

  return {
    id,
    bind: { 'data-itk-layer': id, ...(modeless ? { 'data-itk-modeless': '' } : {}), onShow, onHide, onAfterHide },
    remember(el) { layer.remembered = el || null },
    unregister,
  }
}

/** Test helper: forget every layer (used between tests). */
export function resetLayers() {
  layers.clear()
  opened.length = 0
}
