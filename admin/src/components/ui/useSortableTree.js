// The shared "drag by the handle" composable for trees (SPEC 13.3 I15, 13.4 В3, 13.6): the structure of the editor (SortableTree) and the media folders (FolderTree).
// The same pointer session as useSortableList.js: mouse, finger and pen, no HTML5 drag-and-drop; drop zones before / inside / after by the position over a row; Escape cancels.
//
//   const sort = useSortableTree({ tree, onChange(next, move) { ... }, scrollEl, labelOf, canNest, resolveDrop })
//   rows: sort.rows.value = [{ node, parentId, index, depth }]; on each row :ref="sort.setItemRef(node.id)", the handle v-bind="sort.handleProps(node)",
//   the line of the zone from sort.drop.value = { id, zone } (zone: before | inside | after) while a drag is over a row.
//
// `onChange(newTree, { id, parentId, position })` is called once on release (a drag) or on every key press (the keyboard); an undo by Escape calls it with `move` = null
// and the tree as it was. `tree` is an array of { id, name, children: [] }. A node is never put into itself or its own branch (moveNode answers null).
// Keyboard: on the handle the arrows move the node among its brothers (Up/Down, Home/End), Right nests it into the brother above, Left takes it out after the parent.
// A row that has the focus (the handle is tabindex -1 in a Tree row) does the same with Alt held: v-bind="sort.rowProps(node)" gives its keydown and blur.
// resolveDrop(drop, place) (optional): the owner names the place a drop really lands on when it is not the plain zone (SortableTree: the bottom quarter of an open branch =
// its first child). It gets the drop { id, zone } and the plain place { parentId, position }, answers { parentId, position } (the final index) or nothing to keep the plain one.
// The same answer decides «dropped where it already stood» and is what onChange gets; sort.landing(id, drop) gives it to the owner for its own checks while dragging.
// Escape rule: see useSortableList.js (preventDefault on window, capture phase, so one Escape undoes the move and does not close the layer).
import { computed, onBeforeUnmount, ref, toValue } from 'vue'
import { t } from '@/i18n/index.js'
import { capturePointer, hitKey, startSession, watchEscape, zoneOf } from './useSortableList.js'

function walk(nodes, fn, parent = null, depth = 0) {
  nodes.forEach((n, i) => {
    fn(n, parent, i, depth)
    if (n.children?.length) walk(n.children, fn, n, depth + 1)
  })
}

/** The tree as a flat list in display order: [{ node, parentId, index, depth }]. */
export function flattenTree(nodes) {
  const out = []
  walk(nodes, (node, parent, index, depth) => out.push({ node, parentId: parent?.id ?? null, index, depth }))
  return out
}

function cloneTree(nodes) { return nodes.map((n) => ({ ...n, children: n.children ? cloneTree(n.children) : [] })) }

/** True when `id` lies in the branch under `ancestorId`. */
export function isDescendant(tree, ancestorId, id) {
  let found = false
  walk(tree, (n) => {
    if (n.id !== ancestorId) return
    walk(n.children || [], (c) => { if (c.id === id) found = true })
  })
  return found
}

/** Moves node `id` before / after / inside `targetId`. Returns { tree, parentId, position } (the tree is a copy) or null when that is not allowed. */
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

/** Puts node `id` at `position` (the final index) among the children of `parentId` (null = the top level). Returns { tree, parentId, position } or null when that is not allowed. */
export function placeNode(tree, id, parentId, position) {
  if (parentId != null && (parentId === id || isDescendant(tree, id, parentId))) return null
  const next = cloneTree(tree)
  let moved = null
  const detach = (list) => {
    const i = list.findIndex((n) => n.id === id)
    if (i >= 0) { moved = list.splice(i, 1)[0]; return true }
    return list.some((n) => detach(n.children || []))
  }
  detach(next)
  if (!moved) return null
  const list = parentId == null ? next : flattenTree(next).find((r) => r.node.id === parentId)?.node.children
  if (!list) return null
  const at = Math.max(0, Math.min(position, list.length))
  list.splice(at, 0, moved)
  return { tree: next, parentId: parentId ?? null, position: at }
}

function siblingsOf(tree, id) {
  const flat = flattenTree(tree)
  const row = flat.find((r) => r.node.id === id)
  if (!row) return null
  const list = row.parentId === null ? tree : flat.find((r) => r.node.id === row.parentId).node.children
  return { row, list, i: list.findIndex((n) => n.id === id) }
}

/**
 * options: tree (ref or getter of the nodes), onChange(newTree, move), scrollEl, labelOf (default node.name), canNest(node) (default: always), resolveDrop(drop, place) (default: none),
 * messages: { grabbed(name, place, total), moved(name, parentName | null, place, total), cancelled() } (default: the texts of ui.sort_* and ui.tree_at_*).
 * Returns { rows, dragId, drop, liveMessage, setItemRef(id), handleProps(node), rowProps(node), landing(id, drop) }.
 */
export function useSortableTree(options) {
  const { tree, onChange, scrollEl, labelOf = (n) => n.name, canNest = () => true, resolveDrop = null } = options
  const msg = {
    grabbed: (name, place, total) => t('ui.sort_grabbed', { name, place, total }),
    moved: (name, parent, place, total) => (parent === null ? t('ui.tree_at_top', { name, place, total }) : t('ui.tree_at_parent', { name, parent, place, total })),
    cancelled: () => t('ui.sort_cancelled'),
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

  /** Announces where the node landed: `res` is a result of moveNode, `after` the tree after the move. */
  function announce(node, res, after) {
    const flat = flattenTree(after)
    const parent = res.parentId === null ? null : flat.find((r) => r.node.id === res.parentId).node
    const total = parent === null ? after.length : parent.children.length
    liveMessage.value = msg.moved(labelOf(node), parent === null ? null : labelOf(parent), res.position + 1, total)
  }

  function onPointerMove(x, y) {
    const target = hitKey(els, rows.value.map((r) => r.node.id), x, y)
    if (target == null || target === dragId.value || isDescendant(toValue(tree), dragId.value, target)) { drop.value = null; return }
    const node = rows.value.find((r) => r.node.id === target).node
    drop.value = { id: target, zone: zoneOf(els.get(target).getBoundingClientRect(), y, canNest(node)) }
  }

  /** Where a drop of node `id` on `d` ({ id, zone }) lands: { tree, parentId, position } or null. The plain zone, unless resolveDrop names another place. */
  function landing(id, d) {
    const cur = toValue(tree)
    const res = moveNode(cur, id, d.id, d.zone)
    if (!res || !resolveDrop) return res
    const to = resolveDrop(d, { parentId: res.parentId, position: res.position })
    return to ? placeNode(cur, id, to.parentId, to.position) : res
  }

  function end(commit) {
    const id = dragId.value
    const d = drop.value
    dragId.value = null
    drop.value = null
    session = null
    if (commit && d) {
      const res = landing(id, d)
      const before = rows.value.find((r) => r.node.id === id)
      // dropped where it already stood (after the brother above, before the brother below): nothing to send
      if (res && !(before && before.parentId === res.parentId && before.index === res.position)) {
        onChange(res.tree, { id, parentId: res.parentId, position: res.position })
        announce(flattenTree(res.tree).find((r) => r.node.id === id).node, res, res.tree)
      }
    } else if (!commit) {
      liveMessage.value = msg.cancelled()
    }
  }

  function onPointerdown(event, node) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (session) return
    event.preventDefault?.()
    capturePointer(event)
    dragId.value = node.id
    const flat = rows.value
    const row = flat.find((r) => r.node.id === node.id)
    const total = row ? (row.parentId === null ? toValue(tree).length : flat.find((r) => r.node.id === row.parentId).node.children.length) : 0
    liveMessage.value = msg.grabbed(labelOf(node), row ? row.index + 1 : 0, total)
    session = startSession({ event, scrollEl, onMove: onPointerMove, onEnd: end })
  }

  function applyKey(node, res) {
    if (!res) return
    if (!kbBaseline) { kbBaseline = toValue(tree); stopKb = watchEscape(undoKb) }
    onChange(res.tree, { id: node.id, parentId: res.parentId, position: res.position })
    announce(node, res, res.tree)
  }

  /** The move a key asks for, or null (the edge, nothing above to nest into, already at the top level, an unrelated key). `undefined` = not a move key. */
  function moveByKey(key, node, cur) {
    const s = siblingsOf(cur, node.id)
    if (!s) return null
    if (key === 'ArrowUp' || key === 'Home') {
      const to = key === 'Home' ? 0 : s.i - 1
      return to >= 0 && to !== s.i ? moveNode(cur, node.id, s.list[to].id, 'before') : null
    }
    if (key === 'ArrowDown' || key === 'End') {
      const to = key === 'End' ? s.list.length - 1 : s.i + 1
      return to < s.list.length && to !== s.i ? moveNode(cur, node.id, s.list[to].id, 'after') : null
    }
    if (key === 'ArrowRight') return s.i > 0 && canNest(s.list[s.i - 1]) ? moveNode(cur, node.id, s.list[s.i - 1].id, 'inside') : null // nest: the last child of the brother above
    if (key === 'ArrowLeft') return s.row.parentId !== null ? moveNode(cur, node.id, s.row.parentId, 'after') : null // take out: right after the parent
    return undefined
  }
  const MOVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']

  function onKeydown(event, node, needAlt) {
    if (event.key === 'Escape' && kbBaseline) { event.preventDefault(); undoKb(); return }
    if (!MOVE_KEYS.includes(event.key)) return
    if (needAlt && (!event.altKey || event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))) return // a field inside the row keeps its own Alt + arrows
    event.preventDefault()
    applyKey(node, moveByKey(event.key, node, toValue(tree)))
  }

  /** Attributes of the handle button. */
  function handleProps(node) {
    return {
      'data-sort-handle': '',
      'aria-roledescription': t('ui.sort_roledescription'),
      'aria-label': t('ui.tree_grip_label', { name: labelOf(node) }),
      style: { touchAction: 'none', cursor: 'grab' },
      onPointerdown: (e) => onPointerdown(e, node),
      onKeydown: (e) => onKeydown(e, node, false),
      onBlur: () => onNodeBlur(node),
    }
  }

  /** Listeners for a focusable row whose handle is not a tab stop: Alt + the arrows move the node, Escape undoes. */
  function rowProps(node) {
    return { onKeydown: (e) => onKeydown(e, node, true), onBlur: () => onNodeBlur(node) }
  }

  // Chrome sends blur to a focused row that is moved or redrawn in the DOM; the owner puts the focus back on the same node in nextTick,
  // earlier than this timer, so the undo is dropped only when the focus really left that node.
  function onNodeBlur(node) {
    if (!kbBaseline) return
    setTimeout(() => {
      const row = els.get(node.id)
      if (row?.isConnected && row.contains(document.activeElement)) return
      clearKb()
    }, 0)
  }

  onBeforeUnmount(() => { session?.abort(); clearKb() })

  return { rows, dragId, drop, liveMessage, setItemRef, handleProps, rowProps, landing }
}
