// Prototype of the shared drag-to-reorder composable (SPEC 13.3 I15, 13.4 V3).
// Pointer events only (mouse and finger behave the same, no HTML5 drag-and-drop), keyboard on the handle,
// aria-live announcements, Escape cancels, autoscroll near the container edge.
import { ref, computed, toValue, onBeforeUnmount } from 'vue'

// ---------- pure helpers ----------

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

/** before / inside / after by vertical position in a row (inside only when `canNest`). */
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

/** Key of the registered element under (x, y), else the nearest by centre. `skip` is excluded from the fallback. */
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

// ---------- shared pointer session ----------

function startSession({ event, scrollEl, onMove, onEnd }) {
  const pid = event.pointerId
  let scrollDelta = 0
  let raf = 0
  let last = { x: event.clientX, y: event.clientY }
  const scroller = () => toValue(scrollEl)

  // The first step of a burst only scrolls: the DOM has not re-rendered after the move that just happened,
  // so hit-testing right now would use stale rects. Later steps run from rAF, after Vue has flushed.
  const step = (rerun = true) => {
    raf = 0
    const el = scroller()
    if (!el || scrollDelta === 0) return
    el.scrollTop += scrollDelta
    if (rerun) onMove(last.x, last.y)
    raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame(() => step(true)) : 0
  }
  const move = (e) => {
    if (pid !== undefined && e.pointerId !== undefined && e.pointerId !== pid) return
    last = { x: e.clientX, y: e.clientY }
    onMove(last.x, last.y)
    const el = scroller()
    scrollDelta = el ? autoScrollDelta(el.getBoundingClientRect(), last.y) : 0
    if (scrollDelta !== 0 && !raf) step(false)
  }
  const finish = (commit) => {
    cleanup()
    onEnd(commit)
  }
  const up = (e) => { if (pid === undefined || e.pointerId === undefined || e.pointerId === pid) finish(true) }
  const cancel = (e) => { if (pid === undefined || e.pointerId === undefined || e.pointerId === pid) finish(false) }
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
 * Escape rule (SPEC 7.1, review fix): while a keyboard move can still be undone the composable listens for Escape on window in the CAPTURE phase, which runs before
 * the document-level capture listener of the overlay coordinator, and calls preventDefault(). The coordinator skips an event that is already defaultPrevented, so one Escape
 * undoes the move and does NOT close the Drawer/Dialog the list lives in. (A pointer drag does the same in startSession.) Returns the function that removes the listener.
 */
function watchEscape(undo) {
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); undo() } }
  window.addEventListener('keydown', onKey, true)
  return () => window.removeEventListener('keydown', onKey, true)
}

function capture(e) {
  try { e.currentTarget?.setPointerCapture?.(e.pointerId) } catch { /* jsdom, detached */ }
}

// ---------- flat list (photos, sections) ----------

/**
 * options: items (ref/getter of array), keyOf, labelOf, onChange(newArray), scrollEl (ref/getter of element),
 * messages: { moved(label, pos, total), cancelled(), grabbed(label,pos,total) }.
 */
export function useSortableList(options) {
  const { items, keyOf = (x) => x.id, labelOf = (x) => String(keyOf(x)), onChange, scrollEl } = options
  const msg = {
    grabbed: (l, p, n) => `${l} picked up, position ${p} of ${n}`,
    moved: (l, p, n) => `${l} moved to position ${p} of ${n}`,
    cancelled: () => 'Move cancelled, order restored',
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
    capture(event)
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

  const onBlur = clearKb

  function handleProps(item) {
    return {
      'data-sort-handle': '',
      'aria-roledescription': 'sortable handle',
      style: { touchAction: 'none', cursor: 'grab' },
      onPointerdown: (e) => onPointerdown(e, item),
      onKeydown: (e) => onKeydown(e, item),
      onBlur,
    }
  }

  onBeforeUnmount(() => { session?.abort(); clearKb() })

  return { rows, dragKey, liveMessage, setItemRef, handleProps, isDragging: computed(() => dragKey.value !== null) }
}

// ---------- tree (folders, V3) ----------

function walk(nodes, fn, parent = null, depth = 0) {
  nodes.forEach((n, i) => {
    fn(n, parent, i, depth)
    if (n.children?.length) walk(n.children, fn, n, depth + 1)
  })
}

export function flattenTree(nodes) {
  const out = []
  walk(nodes, (node, parent, index, depth) => out.push({ node, parentId: parent?.id ?? null, index, depth }))
  return out
}

function cloneTree(nodes) { return nodes.map((n) => ({ ...n, children: n.children ? cloneTree(n.children) : [] })) }

export function isDescendant(tree, ancestorId, id) {
  let found = false
  walk(tree, (n) => {
    if (n.id !== ancestorId) return
    walk(n.children || [], (c) => { if (c.id === id) found = true })
  })
  return found
}

/** Moves node `id` before/after/inside `targetId`. Returns { tree, parentId, position } or null if illegal. */
export function moveNode(tree, id, targetId, zone) {
  if (id === targetId || isDescendant(tree, id, targetId)) return null
  const next = cloneTree(tree)
  let moved = null
  const detach = (list) => {
    const i = list.findIndex((n) => n.id === id)
    if (i >= 0) { moved = list.splice(i, 1)[0]; return true }
    return list.some((n) => detach(n.children || []))
  }
  detach(next)
  if (!moved) return null
  let result = null
  const place = (list, parentId) => {
    const i = list.findIndex((n) => n.id === targetId)
    if (i >= 0) {
      if (zone === 'inside') {
        list[i].children.push(moved)
        result = { parentId: targetId, position: list[i].children.length - 1 }
      } else {
        const at = zone === 'before' ? i : i + 1
        list.splice(at, 0, moved)
        result = { parentId, position: at }
      }
      return true
    }
    return list.some((n) => place(n.children || [], n.id))
  }
  place(next, null)
  return result ? { tree: next, ...result } : null
}

function siblingsOf(tree, id) {
  const row = flattenTree(tree).find((r) => r.node.id === id)
  if (!row) return null
  const list = row.parentId === null ? tree : flattenTree(tree).find((r) => r.node.id === row.parentId).node.children
  return { row, list, i: list.findIndex((n) => n.id === id) }
}

/**
 * options: tree (ref/getter of nodes {id,name,children}), onChange(newTree, { id, parentId, position }),
 * scrollEl, labelOf, canNest(node) (default: true), messages.
 * Exposes `drop` = { id, zone } while a drag is over a row (for the indicator line).
 */
export function useSortableTree(options) {
  const { tree, onChange, scrollEl, labelOf = (n) => n.name, canNest = () => true } = options
  const msg = {
    grabbed: (l) => `${l} picked up`,
    moved: (l, where) => `${l} moved ${where}`,
    cancelled: () => 'Move cancelled, order restored',
    ...options.messages,
  }
  const dragId = ref(null)
  const drop = ref(null)
  const liveMessage = ref('')
  const els = new Map()
  let session = null
  let kbBaseline = null
  let stopKb = null
  const clearKb = () => { kbBaseline = null; stopKb?.(); stopKb = null }
  function undoKb() {
    const base = kbBaseline
    clearKb()
    if (!base) return
    onChange(base, null)
    liveMessage.value = msg.cancelled()
  }

  const rows = computed(() => flattenTree(toValue(tree)))
  const setItemRef = (id) => (el) => { if (el) els.set(id, el); else els.delete(id) }

  function describe(res, tr) {
    if (res.parentId === null) return `to top level, position ${res.position + 1}`
    const p = flattenTree(tr).find((r) => r.node.id === res.parentId).node
    return `into ${labelOf(p)}, position ${res.position + 1}`
  }

  function onPointerMove(x, y) {
    const t = hitKey(els, rows.value.map((r) => r.node.id), x, y)
    if (t == null || t === dragId.value || isDescendant(toValue(tree), dragId.value, t)) { drop.value = null; return }
    const node = rows.value.find((r) => r.node.id === t).node
    drop.value = { id: t, zone: zoneOf(els.get(t).getBoundingClientRect(), y, canNest(node)) }
  }

  function end(commit) {
    const id = dragId.value
    const d = drop.value
    dragId.value = null
    drop.value = null
    session = null
    if (commit && d) {
      const res = moveNode(toValue(tree), id, d.id, d.zone)
      if (res) {
        onChange(res.tree, { id, parentId: res.parentId, position: res.position })
        liveMessage.value = msg.moved(labelOf(res.tree && flattenTree(res.tree).find((r) => r.node.id === id).node), describe(res, res.tree))
      }
    } else if (!commit) {
      liveMessage.value = msg.cancelled()
    }
  }

  function onPointerdown(event, node) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (session) return
    event.preventDefault?.()
    capture(event)
    dragId.value = node.id
    liveMessage.value = msg.grabbed(labelOf(node))
    session = startSession({ event, scrollEl, onMove: onPointerMove, onEnd: end })
  }

  function applyKey(node, res) {
    if (!res) return
    if (!kbBaseline) { kbBaseline = toValue(tree); stopKb = watchEscape(undoKb) }
    onChange(res.tree, { id: node.id, parentId: res.parentId, position: res.position })
    liveMessage.value = msg.moved(labelOf(node), describe(res, res.tree))
  }

  function onKeydown(event, node) {
    const cur = toValue(tree)
    if (event.key === 'Escape' && kbBaseline) { event.preventDefault(); undoKb(); return }
    const s = siblingsOf(cur, node.id)
    if (!s) return
    let res = null
    const key = event.key
    if (key === 'ArrowUp' || key === 'Home') {
      const to = key === 'Home' ? 0 : s.i - 1
      if (to >= 0 && to !== s.i) res = moveNode(cur, node.id, s.list[to].id, 'before')
    } else if (key === 'ArrowDown' || key === 'End') {
      const to = key === 'End' ? s.list.length - 1 : s.i + 1
      if (to < s.list.length && to !== s.i) res = moveNode(cur, node.id, s.list[to].id, 'after')
    } else if (key === 'ArrowRight') {
      // indent: become the last child of the previous sibling
      if (s.i > 0 && canNest(s.list[s.i - 1])) res = moveNode(cur, node.id, s.list[s.i - 1].id, 'inside')
    } else if (key === 'ArrowLeft') {
      // outdent: go right after the parent
      if (s.row.parentId !== null) res = moveNode(cur, node.id, s.row.parentId, 'after')
    } else return
    event.preventDefault()
    applyKey(node, res)
  }

  const onBlur = clearKb

  function handleProps(node) {
    return {
      'data-sort-handle': '',
      'aria-roledescription': 'sortable handle',
      style: { touchAction: 'none', cursor: 'grab' },
      onPointerdown: (e) => onPointerdown(e, node),
      onKeydown: (e) => onKeydown(e, node),
      onBlur,
    }
  }

  onBeforeUnmount(() => { session?.abort(); clearKb() })

  return { rows, dragId, drop, liveMessage, setItemRef, handleProps }
}
