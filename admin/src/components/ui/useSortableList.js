// The shared "drag by the handle" composable (SPEC 13.3 I15, 13.6): photos, sections of the editor, repeater blocks, the order grid of a collection.
// Pointer events only (mouse, finger and pen behave the same; no HTML5 drag-and-drop, it is unreliable on iPhone), keyboard on the handle, aria-live announcements,
// Escape cancels, autoscroll near the edge of the scroll container. The folder tree and the structure tree use useSortableTree.js, built on the same session.
//
//   const sort = useSortableList({ items, keyOf: (x) => x.id, labelOf: (x) => x.title, onChange: (next) => (items.value = next), scrollEl })
//   <div v-for="it in sort.rows.value" :key="it.id" :ref="sort.setItemRef(it.id)" :class="{ dragging: sort.dragKey.value === it.id }">
//     <button type="button" v-bind="sort.handleProps(it)"><Icon name="grip" /></button>
//   </div>
//   <div class="sr-only" role="status" aria-live="polite">{{ sort.liveMessage.value }}</div>
//
// While a drag lasts the order is a draft (`rows`), and `onChange(newArray)` is called ONCE on release; a keyboard move calls it at once on every press.
// Escape rule (SPEC 13.6): the key that cancels a drag or undoes keyboard moves is taken with preventDefault() in the capture phase on window, which runs before the layer
// coordinator (overlayStack.js); the coordinator skips a defaultPrevented event, so that Escape does not also close the Drawer or Dialog the list lives in. The next one does.
import { computed, onBeforeUnmount, ref, toValue } from 'vue'
import { t } from '@/i18n/index.js'

// ---------- pure helpers (also used by useSortableTree.js) ----------

export function moveItem(list, from, to) {
  const next = list.slice()
  const [it] = next.splice(from, 1)
  next.splice(Math.max(0, Math.min(next.length, to)), 0, it)
  return next
}

/** Speed (px per step, signed) for autoscroll: 0 when the pointer is farther than `edge` from both rect edges. */
export function autoScrollDelta(rect, y, edge = 48, max = 18) {
  if (y < rect.top + edge) return -Math.ceil(max * Math.min(1, (rect.top + edge - y) / edge))
  if (y > rect.bottom - edge) return Math.ceil(max * Math.min(1, (y - (rect.bottom - edge)) / edge))
  return 0
}

/** before / inside / after by the vertical position in a row (inside only when `canNest`, the quarters at the top and bottom are before / after). */
export function zoneOf(rect, y, canNest = true) {
  const h = rect.bottom - rect.top || 1
  const f = (y - rect.top) / h
  if (!canNest) return f < 0.5 ? 'before' : 'after'
  return f < 0.25 ? 'before' : f > 0.75 ? 'after' : 'inside'
}

function contains(r, x, y) { return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom }
function dist2(r, x, y) {
  const dx = (r.left + r.right) / 2 - x
  const dy = (r.top + r.bottom) / 2 - y
  return dx * dx + dy * dy
}

/** The key of the registered element under (x, y), else the nearest by its centre. */
export function hitKey(els, keys, x, y) {
  let best = null
  let bestD = Infinity
  for (const k of keys) {
    const el = els.get(k)
    if (!el) continue
    const r = el.getBoundingClientRect()
    if (contains(r, x, y)) return k
    const d = dist2(r, x, y)
    if (d < bestD) { bestD = d; best = k }
  }
  return best
}

// ---------- the pointer session shared with the tree ----------

/** One drag: window listeners from the moment of pointerdown to the release. `onMove(x, y)` on every move, `onEnd(commit)` once. Returns { abort }. */
export function startSession({ event, scrollEl, onMove, onEnd }) {
  const pid = event.pointerId
  let scrollDelta = 0
  let raf = 0
  let last = { x: event.clientX, y: event.clientY }
  const scroller = () => toValue(scrollEl)

  // The first step of a burst only scrolls: the DOM has not re-rendered after the move that just happened, so hit-testing right now would use stale rects.
  // Later steps run from rAF, after Vue has flushed.
  const step = (rerun = true) => {
    raf = 0
    const el = scroller()
    if (!el || scrollDelta === 0) return
    el.scrollTop += scrollDelta
    if (rerun) onMove(last.x, last.y)
    raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame(() => step(true)) : 0
  }
  const mine = (e) => pid === undefined || e.pointerId === undefined || e.pointerId === pid
  const move = (e) => {
    if (!mine(e)) return
    last = { x: e.clientX, y: e.clientY }
    onMove(last.x, last.y)
    const el = scroller()
    scrollDelta = el ? autoScrollDelta(el.getBoundingClientRect(), last.y) : 0
    if (scrollDelta !== 0 && !raf) step(false)
  }
  let finished = false
  const finish = (commit) => {
    if (finished) return
    finished = true
    cleanup()
    onEnd(commit)
  }
  const up = (e) => { if (mine(e)) finish(true) }
  const cancel = (e) => { if (mine(e)) finish(false) }
  // Escape during a drag: this one cancels the drag only (preventDefault: the coordinator skips it)
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); finish(false) } }
  function cleanup() {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key, true)
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
    raf = 0
    scrollDelta = 0
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key, true)
  return { abort: () => finish(false) }
}

/**
 * While a keyboard move can still be undone the composable listens for Escape on window in the CAPTURE phase (before the coordinator of overlayStack.js) and takes it.
 * Returns the function that removes the listener.
 */
export function watchEscape(undo) {
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); undo() } }
  window.addEventListener('keydown', onKey, true)
  return () => window.removeEventListener('keydown', onKey, true)
}

/** Keep the pointer on the handle even when it leaves it (a no-op where there is no pointer capture: jsdom, a detached node). */
export function capturePointer(e) {
  try { e.currentTarget?.setPointerCapture?.(e.pointerId) } catch { /* nothing to capture */ }
}

// ---------- a flat list or a grid ----------

/**
 * options: items (ref or getter of the array), keyOf (default x.id), labelOf (default String(key)), onChange(newArray), scrollEl (ref or getter of the scroll container),
 * messages: { grabbed(name, place, total), moved(name, place, total), cancelled() } (default: the texts of ui.sort_*).
 * Returns { rows, dragKey, isDragging, liveMessage, setItemRef(key), handleProps(item) }.
 */
export function useSortableList(options) {
  const { items, keyOf = (x) => x.id, labelOf = (x) => String(keyOf(x)), onChange, scrollEl } = options
  const msg = {
    grabbed: (name, place, total) => t('ui.sort_grabbed', { name, place, total }),
    moved: (name, place, total) => t('ui.sort_moved', { name, place, total }),
    cancelled: () => t('ui.sort_cancelled'),
    ...options.messages,
  }
  const draft = ref(null)
  const dragKey = ref(null)
  const liveMessage = ref('')
  const els = new Map()
  let session = null
  let original = null
  let kbBaseline = null
  let stopKb = null
  const clearKb = () => { kbBaseline = null; stopKb?.(); stopKb = null }
  function undoKb() {
    const base = kbBaseline
    clearKb()
    if (!base) return
    onChange(base)
    liveMessage.value = msg.cancelled()
  }

  const rows = computed(() => draft.value ?? toValue(items))
  const setItemRef = (key) => (el) => { if (el) els.set(key, el); else els.delete(key) }

  function announceMove(list, key) {
    const i = list.findIndex((x) => keyOf(x) === key)
    liveMessage.value = msg.moved(labelOf(list[i]), i + 1, list.length)
  }

  function onPointerMove(x, y) {
    const list = draft.value
    if (!list) return
    const target = hitKey(els, list.map(keyOf), x, y)
    if (target == null || target === dragKey.value) return
    const from = list.findIndex((it) => keyOf(it) === dragKey.value)
    const to = list.findIndex((it) => keyOf(it) === target)
    if (from < 0 || to < 0 || from === to) return
    draft.value = moveItem(list, from, to)
  }

  function end(commit) {
    const finalList = draft.value
    const key = dragKey.value
    draft.value = null
    dragKey.value = null
    session = null
    if (commit && finalList && original && finalList.some((it, i) => keyOf(it) !== keyOf(original[i]))) {
      onChange(finalList)
      announceMove(finalList, key)
    } else if (!commit) {
      liveMessage.value = msg.cancelled()
    }
    original = null
  }

  function onPointerdown(event, item) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (session) return
    event.preventDefault?.()
    capturePointer(event)
    original = toValue(items).slice()
    draft.value = original.slice()
    dragKey.value = keyOf(item)
    const i = original.findIndex((it) => keyOf(it) === dragKey.value)
    liveMessage.value = msg.grabbed(labelOf(item), i + 1, original.length)
    session = startSession({ event, scrollEl, onMove: onPointerMove, onEnd: end })
  }

  function onKeydown(event, item) {
    const list = toValue(items)
    const key = keyOf(item)
    const from = list.findIndex((it) => keyOf(it) === key)
    if (event.key === 'Escape' && kbBaseline) { event.preventDefault(); undoKb(); return }
    let to = null
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') to = from - 1
    else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') to = from + 1
    else if (event.key === 'Home') to = 0
    else if (event.key === 'End') to = list.length - 1
    else return
    event.preventDefault()
    to = Math.max(0, Math.min(list.length - 1, to))
    if (to === from) return
    if (!kbBaseline) { kbBaseline = list.slice(); stopKb = watchEscape(undoKb) }
    const next = moveItem(list, from, to)
    onChange(next)
    announceMove(next, key)
  }

  /** Attributes of the handle button: v-bind="sort.handleProps(item)". The aria-label can be overridden by binding your own after it. */
  function handleProps(item) {
    return {
      'data-sort-handle': '',
      'aria-roledescription': t('ui.sort_roledescription'),
      'aria-label': t('ui.sort_handle_label', { name: labelOf(item) }),
      style: { touchAction: 'none', cursor: 'grab' },
      onPointerdown: (e) => onPointerdown(e, item),
      onKeydown: (e) => onKeydown(e, item),
      onBlur: onHandleBlur,
    }
  }

  // Chrome sends blur to a focused node that Vue moves in the DOM (ArrowUp, Home, End move the row of the focused handle). The owner puts the focus back in nextTick,
  // earlier than this timer, so the undo is dropped only when the focus really left the handle.
  function onHandleBlur(e) {
    const el = e.currentTarget
    if (!kbBaseline) return
    setTimeout(() => {
      if (el?.isConnected && document.activeElement === el) return
      clearKb()
    }, 0)
  }

  onBeforeUnmount(() => { session?.abort(); clearKb() })

  return { rows, dragKey, isDragging: computed(() => dragKey.value !== null), liveMessage, setItemRef, handleProps }
}
