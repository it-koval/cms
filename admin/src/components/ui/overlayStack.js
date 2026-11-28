// The coordinator of overlay layers (SPEC 7.1, 7.3, 13.6): one Escape listener, one layer closed per press, focus in and focus back.
// PrimeVue closes Dialog, Drawer and Popover on Escape by a listener on `document` that knows nothing about the other layers, so every overlay of the core
// sets :close-on-escape="false" and registers here; this module decides which layer gets the key.
//
//   const layer = useLayer({ close, initial, restoreFocus, modeless, scrollLock })   // in setup()
//   <Drawer v-bind="layer.bind" :close-on-escape="false" ... />                      // bind = { data-itk-layer, onShow, onHide, onAfterHide }
//   layer.remember(event.currentTarget)                                              // wrappers that open by an event: the element focus goes back to
//
// The transitional useOverlay() at the end keeps the old Modal, Drawer and Popover (until stage 8) in the same stack; src/components/ui/focus.js re-exports it.
import { getCurrentInstance, nextTick, onBeforeUnmount, watch } from 'vue'
import { vp } from '@/utils/viewport.js'

/** Fixed against the real DOM by prototype P8 (every kind is exactly one direct child of body with a z-index above 1000). */
export const OVERLAY_SELECTOR = [
  '.p-dialog-mask', '.p-drawer-mask', '.p-popover', '.p-menu-overlay', '.p-select-overlay', '.p-multiselect-overlay',
  '.p-datepicker-panel', '.p-autocomplete-overlay', '.p-colorpicker-panel', '[data-itk-layer]', '.scrim', '.pop',
  // panels of components we do not use yet but a plugin or a later stage may
  '.p-treeselect-overlay', '.p-cascadeselect-overlay', '.p-tieredmenu-overlay', '.p-contextmenu', '.p-confirmpopup',
].join(', ')
/** Never count as a layer: they must not stop Escape from closing the layer under them. */
export const IGNORED_SELECTOR = '.p-tooltip, .p-toast'

const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=color]),textarea,[contenteditable="true"]'
const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]'

/** The class PrimeVue puts on body while a modal Dialog or a Drawer with blockScroll is open (it has no counter: see onAfterHide). */
export const SCROLL_LOCK_CLASS = 'p-overflow-hidden'

const layers = new Map() // id -> { close, initial, restoreFocus, remembered, open, seq, priority, scrollLock }
const opened = [] // ids of open layers, in opening order
let seq = 0
let openSeq = 0

/** Direct children of body that look like an overlay (the Portal of PrimeVue puts every overlay there). */
export function overlayCandidates() {
  if (typeof document === 'undefined') return []
  return [...document.body.children].filter((el) => el.matches(OVERLAY_SELECTOR) && !el.matches(IGNORED_SELECTOR))
}

const ownRoot = (el) => (el.hasAttribute('data-itk-layer') ? el : el.querySelector('[data-itk-layer]'))

/**
 * True when some overlay (ours or a PrimeVue panel) is in body. A modeless layer (the editor sidebar: Drawer position=left :modal=false)
 * does not count: it is open all the time and must not switch off the global Escape of the page editor.
 */
export function hasOpenOverlay() {
  return overlayCandidates().some((el) => {
    const own = ownRoot(el)
    return !(own && own.hasAttribute('data-itk-modeless'))
  })
}

/** The panels of Select and MultiSelect: after they close they stay in body for the leave animation. */
const SELECT_PANEL = '.p-select-overlay, .p-multiselect-overlay'

const zOf = (el) => parseInt(getComputedStyle(el).zIndex, 10) || 0

/**
 * The topmost candidate: the highest computed z-index. On a tie two registered layers go by who opened later, otherwise the last one in DOM order.
 * DOM order alone is wrong: a Portal is placed where its component mounted, not where it opened.
 */
export function topCandidate() {
  let top = null
  let topKey = null
  for (const el of overlayCandidates()) {
    const own = ownRoot(el)
    const known = own && layers.get(own.getAttribute('data-itk-layer'))
    // a registered layer that already fired `hide` only plays its leave animation: it must not shadow the layer below
    if (known && !known.open) continue
    // a Select or MultiSelect panel that plays its leave animation (no combobox is expanded for it any more) must not take a second quick Escape from the layer below
    if (el.matches(SELECT_PANEL) && !openCombobox(el)) continue
    const key = { z: zOf(el), priority: known ? known.priority : 0, seq: known ? known.seq : -1 }
    const beats = !topKey || key.z > topKey.z || (key.z === topKey.z && (key.priority > topKey.priority
      || (key.priority === topKey.priority && (key.seq < 0 || topKey.seq < 0 || key.seq >= topKey.seq))))
    if (beats) { top = el; topKey = key }
  }
  return top
}

function rootOf(id) {
  return document.querySelector(`[data-itk-layer="${id}"]`)
}

/** The combobox that owns an open Select or MultiSelect panel (aria-controls points to the id of its list), or null. A Select has its label span; a MultiSelect a hidden readonly input. */
function openCombobox(panel) {
  const listId = panel.querySelector('[role="listbox"]')?.id
  return listId ? [...document.querySelectorAll('[role="combobox"][aria-expanded="true"]')].find((el) => el.getAttribute('aria-controls') === listId) || null : null
}

/** The element a click on which toggles the list of this panel, or null (an editable Select: its input has its own Escape). */
function selectTrigger(panel) {
  if (!panel.matches(SELECT_PANEL)) return null
  const combo = openCombobox(panel)
  if (!combo) return null
  const root = combo.closest('.p-select, .p-multiselect') // the container's click handler toggles the list (MultiSelect ignores a click on its own input)
  if (combo.tagName === 'INPUT' && !(root && root.classList.contains('p-multiselect'))) return null
  return root || combo
}

function onKeydown(event) {
  if (event.key !== 'Escape' || event.isComposing) return
  // An Escape that something else already took (event.defaultPrevented: a drag session or an undoable keyboard move of useSortableList, which listen on
  // window in the capture phase, before this listener) does not close a layer as well. The next Escape does.
  if (event.defaultPrevented) return
  const top = topCandidate()
  if (!top) return
  const root = ownRoot(top)
  if (!root) {
    // a panel of Select, MultiSelect, DatePicker or a plugin overlay: the component closes itself. But Select and MultiSelect ignore Escape on an Android user agent
    // (a phone emulation, a tablet with a keyboard) and lose it when the focus is not in them, so their list is closed here, one layer per press
    const trigger = selectTrigger(top)
    if (trigger) { event.preventDefault(); event.stopImmediatePropagation(); trigger.click() } // the click of the container toggles the open list: PrimeVue hides it and gives the focus back
    return
  }
  const layer = layers.get(root.getAttribute('data-itk-layer'))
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
  // touch rule (SPEC 7.4): a filled text field is not focused on a finger, the keyboard would cover the layer
  if (target && isTouch() && target.matches(TEXT_FIELD) && String(target.value ?? target.textContent).trim()) {
    target = [...root.querySelectorAll(FOCUSABLE)].find((el) => !el.matches(TEXT_FIELD) && !el.closest('.p-hidden-accessible')) || null // the focus-trap sentinels of PrimeVue are not a target
  }
  return target
}

/** A layer counts only while its root is in the DOM: a component that unmounted while its layer was open (v-if on a viewport change) never fires `hide`. */
const alive = (id) => typeof document !== 'undefined' && !!rootOf(id)
function prune(except) {
  for (let i = opened.length - 1; i >= 0; i--) {
    if (opened[i] !== except && !alive(opened[i])) opened.splice(i, 1)
  }
}
const lockOf = (id) => { const l = layers.get(id); return typeof l?.scrollLock === 'function' ? l.scrollLock() : !!l?.scrollLock }

/**
 * Registers an overlay in the stack. Call in setup(). Put `v-bind="layer.bind"` on Dialog, Drawer, Popover, Menu and set :close-on-escape="false" where the prop exists.
 * close: called by the coordinator on Escape, holds every guard of the screen (busy, unsaved edits, closeDisabled: then it does nothing).
 * initial: selector, or a function returning one at the moment of opening. restoreFocus: false for Dialog and ConfirmDialog (they return focus themselves).
 * scrollLock: boolean or function; true while the layer's component blocks page scroll (modal Dialog, Drawer with :block-scroll): keeps the lock while another such layer is open.
 * modeless: a layer that is open all the time and does not block the page (hasOpenOverlay() ignores it, Escape still closes it).
 */
export function useLayer({ close, initial, restoreFocus = true, modeless = false, scrollLock = false } = {}) {
  const id = `l${++seq}`
  const layer = { close, initial, restoreFocus, remembered: null, open: false, scrollLock, seq: 0, priority: 0 }
  layers.set(id, layer)

  const unregister = () => {
    layer.open = false
    const i = opened.indexOf(id)
    if (i >= 0) opened.splice(i, 1)
    layers.delete(id)
  }

  function onShow() {
    layer.open = true
    layer.seq = ++openSeq
    prune(id)
    const i = opened.indexOf(id)
    if (i >= 0) opened.splice(i, 1)
    opened.push(id) // always the last: a stale entry of an earlier opening must not keep the old place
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
    // Dialog and Drawer focus `[autofocus]` themselves; Menu popup focuses its list before `show`: set the mark, then check in a microtask
    root.querySelectorAll('[autofocus]').forEach((el) => el.removeAttribute('autofocus'))
    target.setAttribute('autofocus', '')
    const autoFocused = document.activeElement
    Promise.resolve().then(() => {
      const active = document.activeElement
      if (active !== target && (!root.contains(active) || active === autoFocused)) target.focus({ preventScroll: true })
    })
  }

  function onHide() {
    prune(id)
    const wasTop = opened.at(-1) === id
    layer.open = false
    const i = opened.indexOf(id)
    if (i >= 0) opened.splice(i, 1)
    const back = layer.remembered
    layer.remembered = null
    // focus goes back only when it was lost with the layer (body, nothing, or still inside it); a click on another field that closed the layer keeps its focus
    const active = document.activeElement
    const lost = !active || active === document.body || !!rootOf(id)?.contains(active)
    if (layer.restoreFocus && wasTop && lost && back && document.contains(back)) back.focus({ preventScroll: true })
  }

  // PrimeVue blocks page scroll with one class and no counter: the first of two stacked modal layers to finish hiding removes it for both
  // (blockBodyScroll/unblockBodyScroll). `after-hide` comes after that removal, so a layer that still has a lock open puts the class back.
  function onAfterHide() {
    if (opened.some((id) => alive(id) && lockOf(id))) document.body.classList.add(SCROLL_LOCK_CLASS)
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

// ---------- transitional: the old Modal, Drawer and Popover (removed with them on stage 8) ----------

const FOCUS_OLD = 'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"],[contenteditable="true"]'
// several old overlays may be open at once (a dialog over a drawer): the page lock is released by the last one
let locks = 0
const oldOverlays = []
const lockPage = (on) => {
  if (typeof document === 'undefined') return
  locks = Math.max(0, locks + (on ? 1 : -1))
  document.body.classList.toggle('ov-lock', locks > 0)
}

/**
 * The old signature of focus.js: focus in on open, Tab kept inside, focus given back on close, page lock on a phone and a touch tablet.
 * Escape no longer has a listener of its own: the old overlay is a layer of the same stack (its root gets data-itk-layer) and the coordinator calls `onEsc`.
 * `top` raises it above the other old overlays when their z-index is the same.
 */
export function useOverlay(elRef, isOpen, { onEsc, initial, top = false, lock = true, restore = true } = {}) {
  let prev = null
  let locked = false
  const id = `l${++seq}`
  const layer = { close: onEsc, restoreFocus: false, remembered: null, open: false, scrollLock: false, seq: 0, priority: top ? 1 : 0 }
  layers.set(id, layer)
  const overlay = { top }
  const isTop = () => (oldOverlays.findLast((entry) => entry.top) ?? oldOverlays.at(-1)) === overlay
  const keydown = (e) => {
    if (e.key !== 'Tab' || !elRef.value || !isTop()) return
    const list = [...elRef.value.querySelectorAll(FOCUS_OLD)].filter((x) => x.offsetParent !== null)
    if (!list.length) return
    const first = list[0]
    const last = list[list.length - 1]
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault() } else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault() }
  }
  const release = () => { if (locked) { locked = false; lockPage(false) } }
  const remove = () => {
    const index = oldOverlays.indexOf(overlay)
    if (index >= 0) oldOverlays.splice(index, 1)
    layer.open = false
    document.removeEventListener('keydown', keydown, true)
    release()
  }
  watch(isOpen, async (v) => {
    if (v) {
      prev = document.activeElement
      oldOverlays.push(overlay)
      layer.open = true
      layer.seq = ++openSeq
      document.addEventListener('keydown', keydown, true)
      if (lock && (vp.phone || (vp.compact && vp.touch)) && !locked) { locked = true; lockPage(true) }
      await nextTick()
      elRef.value?.setAttribute('data-itk-layer', id)
      if (!isTop()) return
      const root = elRef.value
      const selector = typeof initial === 'function' ? initial() : initial
      let wanted = selector && root && root.querySelector(selector)
      // a finger: a text field that gets the focus at once brings the keyboard up over the dialog. So only an empty field is focused (a «new …» dialog, a search); the settings of something that exists open without the keyboard
      if (wanted && (vp.touch || vp.phone) && wanted.matches(TEXT_FIELD) && String(wanted.value ?? wanted.textContent).trim()) wanted = null
      const first = root && [...root.querySelectorAll(FOCUS_OLD)].find((x) => !(vp.touch || vp.phone) || !x.matches(TEXT_FIELD))
      const target = wanted || first || (root && root.querySelector(FOCUS_OLD))
      if (target) target.focus({ preventScroll: true })
    } else {
      const restoreFocus = isTop()
      remove()
      if (restore && restoreFocus && prev && document.contains(prev)) prev.focus({ preventScroll: true })
      prev = null
    }
  }, { immediate: true })
  onBeforeUnmount(() => { remove(); layers.delete(id) })
}
